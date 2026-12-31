package events

import (
	"context"
	"testing"
)

func TestLoopPreventionAndRouting(t *testing.T) {
	ctx := context.Background()
	bus := NewMemoryBus()

	var syncGot, melodyGot, driveGot int

	bus.Subscribe(AppPixelSync, func(ctx context.Context, env Envelope) error {
		syncGot++
		return nil
	})
	bus.Subscribe(AppPixelMelody, func(ctx context.Context, env Envelope) error {
		melodyGot++
		return nil
	})
	bus.Subscribe(AppPixelDrive, func(ctx context.Context, env Envelope) error {
		driveGot++
		return nil
	})

	// 1. Audio uploaded to PixelDrive routes to BOTH PixelSync and PixelMelody, never back to PixelDrive.
	audio := NewEnvelope(TopicFileIngested, AppPixelDrive, "f1", "sha256:aaa", "audio/flac", ClassifyByMIME("audio/flac"))
	if err := bus.Publish(ctx, audio); err != nil {
		t.Fatalf("publish audio: %v", err)
	}
	if syncGot != 1 || melodyGot != 1 || driveGot != 0 {
		t.Fatalf("unexpected audio counts: sync=%d melody=%d drive=%d", syncGot, melodyGot, driveGot)
	}

	// 2. Duplicate publish is deduplicated cleanly.
	if err := bus.Publish(ctx, audio); err != nil {
		t.Fatalf("re-publish audio: %v", err)
	}
	if syncGot != 1 || melodyGot != 1 {
		t.Fatalf("duplicate event was not deduplicated: sync=%d melody=%d", syncGot, melodyGot)
	}

	// 3. Document-classified photo from PixelSync routes to PixelDrive only (never bounces back to PixelSync).
	photo := NewEnvelope(TopicFileIngested, AppPixelDrive, "f2", "sha256:bbb", "image/jpeg", ClassMedia)
	docBack := photo.DeriveNext(TopicMediaClassified, AppPixelSync, ClassDocument)
	if err := bus.Publish(ctx, docBack); err != nil {
		t.Fatalf("publish docBack: %v", err)
	}
	if driveGot != 1 || syncGot != 1 {
		t.Fatalf("document event misrouted: drive=%d sync=%d", driveGot, syncGot)
	}

	// 4. Excessive hop count goes to dead-letter queue.
	tooDeep := docBack.DeriveNext(TopicMediaClassified, AppPixelDrive, ClassMedia)
	if err := bus.Publish(ctx, tooDeep); err != nil {
		t.Fatalf("publish tooDeep: %v", err)
	}
	if len(bus.DeadLetters()) != 1 {
		t.Fatalf("expected 1 dead letter, got %d", len(bus.DeadLetters()))
	}
}
