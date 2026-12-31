package events

import (
	"crypto/rand"
	"encoding/hex"
	"strings"
	"time"
)

// AppName identifies the service emitting or consuming an event.
type AppName string

const (
	AppPixelDrive  AppName = "pixeldrive"
	AppPixelSync   AppName = "pixelsync"
	AppPixelMelody AppName = "pixelmelody"
)

// Topic identifies the event stream subject.
type Topic string

const (
	TopicFileIngested    Topic = "file.ingested"
	TopicMediaClassified Topic = "media.classified"
	TopicAudioIndexed    Topic = "audio.indexed"
)

// Classification describes how media should be routed across apps.
type Classification string

const (
	ClassMedia    Classification = "media"
	ClassDocument Classification = "document"
	ClassAudio    Classification = "audio"
	ClassOther    Classification = "other"
)

// MaxHopCount prevents bidirectional ping-pong loops between PixelDrive and PixelSync.
const MaxHopCount = 1

// Envelope is the canonical event contract shared across PixelDrive, PixelSync, and PixelMelody.
// Events carry references/metadata only—never raw media payloads.
type Envelope struct {
	EventID        string         `json:"event_id"`
	Topic          Topic          `json:"topic"`
	OriginApp      AppName        `json:"origin_app"`
	CorrelationID  string         `json:"correlation_id"`
	FileID         string         `json:"file_id"`
	ContentHash    string         `json:"content_hash"`
	MIME           string         `json:"mime"`
	Classification Classification `json:"classification"`
	StorageKey     string         `json:"storage_key,omitempty"`
	SizeBytes      int64          `json:"size_bytes,omitempty"`
	HopCount       int            `json:"hop_count"`
	CreatedAt      time.Time      `json:"created_at"`
}

// NewEnvelope creates a validated event envelope with defaults populated.
func NewEnvelope(topic Topic, origin AppName, fileID, contentHash, mime string, class Classification) Envelope {
	id := newID()
	return Envelope{
		EventID:        id,
		Topic:          topic,
		OriginApp:      origin,
		CorrelationID:  id,
		FileID:         fileID,
		ContentHash:    contentHash,
		MIME:           strings.ToLower(strings.TrimSpace(mime)),
		Classification: class,
		HopCount:       0,
		CreatedAt:      time.Now().UTC(),
	}
}

// ClassifyByMIME returns the initial routing classification for an uploaded file.
func ClassifyByMIME(mime string) Classification {
	m := strings.ToLower(strings.TrimSpace(mime))
	switch {
	case strings.HasPrefix(m, "audio/"):
		return ClassAudio
	case strings.HasPrefix(m, "image/"), strings.HasPrefix(m, "video/"):
		return ClassMedia
	case m == "application/pdf",
		strings.HasPrefix(m, "application/vnd.openxmlformats-officedocument"),
		strings.HasPrefix(m, "application/msword"),
		strings.HasPrefix(m, "text/"):
		return ClassDocument
	default:
		return ClassOther
	}
}

// DedupKey returns a deterministic idempotency key for (content_hash, consumer).
func (e Envelope) DedupKey(consumer AppName) string {
	return string(consumer) + ":" + e.ContentHash + ":" + string(e.Topic)
}

// ShouldProcess enforces all deadlock & infinite-loop guards for a consumer.
// Rules:
//  1. Drop any event whose hop_count exceeds MaxHopCount.
//  2. Ignore self-originated events.
//  3. Route only relevant classifications/MIMEs per consumer.
//  4. Document-classified photos emitted by PixelSync never bounce back to PixelSync.
func (e Envelope) ShouldProcess(consumer AppName) bool {
	if e.HopCount > MaxHopCount {
		return false
	}
	if e.OriginApp == consumer {
		return false
	}
	switch consumer {
	case AppPixelSync:
		if e.Classification == ClassDocument {
			return false
		}
		return e.Topic == TopicFileIngested &&
			(e.Classification == ClassMedia || e.Classification == ClassAudio ||
				strings.HasPrefix(e.MIME, "image/") ||
				strings.HasPrefix(e.MIME, "video/") ||
				strings.HasPrefix(e.MIME, "audio/"))
	case AppPixelMelody:
		return (e.Topic == TopicFileIngested || e.Topic == TopicMediaClassified) &&
			(e.Classification == ClassAudio || strings.HasPrefix(e.MIME, "audio/"))
	case AppPixelDrive:
		return e.Topic == TopicMediaClassified && e.Classification == ClassDocument
	default:
		return false
	}
}

// DeriveNext creates a follow-up event preserving correlation_id and incrementing hop_count.
func (e Envelope) DeriveNext(topic Topic, nextOrigin AppName, class Classification) Envelope {
	return Envelope{
		EventID:        newID(),
		Topic:          topic,
		OriginApp:      nextOrigin,
		CorrelationID:  e.CorrelationID,
		FileID:         e.FileID,
		ContentHash:    e.ContentHash,
		MIME:           e.MIME,
		Classification: class,
		StorageKey:     e.StorageKey,
		SizeBytes:      e.SizeBytes,
		HopCount:       e.HopCount + 1,
		CreatedAt:      time.Now().UTC(),
	}
}

func newID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
