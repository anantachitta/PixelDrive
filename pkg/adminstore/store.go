package adminstore

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const maxEvents = 500

// EventRecord represents a PixelDrive audit / system event entry.
type EventRecord struct {
	ID        string    `json:"id"`
	Category  string    `json:"category"` // auth | file | share | sync | system | admin
	Severity  string    `json:"severity"` // info | warn | error
	Actor     string    `json:"actor"`
	Message   string    `json:"message"`
	Metadata  string    `json:"metadata,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

// AbuseReport represents a user-submitted content/share abuse report.
type AbuseReport struct {
	ID         string    `json:"id"`
	TargetURI  string    `json:"target_uri"`
	Reporter   string    `json:"reporter"`
	Reason     string    `json:"reason"`
	Details    string    `json:"details,omitempty"`
	Status     string    `json:"status"` // open | reviewing | resolved | dismissed
	Resolution string    `json:"resolution,omitempty"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

// OrderRecord represents a storage quota plan order / manual grant.
type OrderRecord struct {
	ID        string    `json:"id"`
	UserEmail string    `json:"user_email"`
	PlanName  string    `json:"plan_name"`
	QuotaGB   int64     `json:"quota_gb"`
	AmountUSD float64   `json:"amount_usd"`
	Currency  string    `json:"currency"`
	Status    string    `json:"status"` // pending | active | completed | refunded
	Note      string    `json:"note,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// Store is a thread-safe JSON-persisted store for PixelDrive's native admin extensions.
type Store struct {
	mu      sync.RWMutex
	dataDir string
	events  []EventRecord
	abuse   []AbuseReport
	orders  []OrderRecord
}

var (
	defaultOnce  sync.Once
	defaultStore *Store
)

// Default returns the process-wide admin store rooted at ./data.
func Default() *Store {
	defaultOnce.Do(func() {
		defaultStore = New("data")
	})
	return defaultStore
}

// New initializes a Store persisted in dataDir.
func New(dataDir string) *Store {
	s := &Store{dataDir: dataDir}
	_ = os.MkdirAll(dataDir, 0o755)
	s.load(filepath.Join(dataDir, "events.json"), &s.events)
	s.load(filepath.Join(dataDir, "abuse_reports.json"), &s.abuse)
	s.load(filepath.Join(dataDir, "orders.json"), &s.orders)
	if len(s.events) == 0 {
		s.events = []EventRecord{{
			ID:        newID(),
			Category:  "system",
			Severity:  "info",
			Actor:     "system",
			Message:   "PixelDrive audit event log initialized",
			CreatedAt: time.Now().UTC(),
		}}
		s.save(filepath.Join(dataDir, "events.json"), s.events)
	}
	return s
}

func (s *Store) load(path string, target any) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return
	}
	_ = json.Unmarshal(raw, target)
}

func (s *Store) save(path string, value any) {
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	raw, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return
	}
	_ = os.WriteFile(path, raw, 0o600)
}

func newID() string {
	var b [8]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

// --- Events ---

func (s *Store) ListEvents(limit int) []EventRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if limit <= 0 || limit > len(s.events) {
		limit = len(s.events)
	}
	out := make([]EventRecord, limit)
	copy(out, s.events[:limit])
	return out
}

func (s *Store) AddEvent(rec EventRecord) EventRecord {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec.ID == "" {
		rec.ID = newID()
	}
	if rec.Category == "" {
		rec.Category = "system"
	}
	if rec.Severity == "" {
		rec.Severity = "info"
	}
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = time.Now().UTC()
	}
	s.events = append([]EventRecord{rec}, s.events...)
	if len(s.events) > maxEvents {
		s.events = s.events[:maxEvents]
	}
	s.save(filepath.Join(s.dataDir, "events.json"), s.events)
	return rec
}

func (s *Store) ClearEvents() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.events = []EventRecord{}
	s.save(filepath.Join(s.dataDir, "events.json"), s.events)
}

// --- Abuse Reports ---

func (s *Store) ListAbuse() []AbuseReport {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]AbuseReport, len(s.abuse))
	copy(out, s.abuse)
	return out
}

func (s *Store) AddAbuse(r AbuseReport) AbuseReport {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UTC()
	r.ID = newID()
	if r.Status == "" {
		r.Status = "open"
	}
	r.CreatedAt = now
	r.UpdatedAt = now
	s.abuse = append([]AbuseReport{r}, s.abuse...)
	s.save(filepath.Join(s.dataDir, "abuse_reports.json"), s.abuse)
	return r
}

func (s *Store) UpdateAbuse(id, status, resolution string) (AbuseReport, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.abuse {
		if s.abuse[i].ID == id {
			if status != "" {
				s.abuse[i].Status = status
			}
			s.abuse[i].Resolution = resolution
			s.abuse[i].UpdatedAt = time.Now().UTC()
			s.save(filepath.Join(s.dataDir, "abuse_reports.json"), s.abuse)
			return s.abuse[i], true
		}
	}
	return AbuseReport{}, false
}

func (s *Store) DeleteAbuse(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.abuse {
		if s.abuse[i].ID == id {
			s.abuse = append(s.abuse[:i], s.abuse[i+1:]...)
			s.save(filepath.Join(s.dataDir, "abuse_reports.json"), s.abuse)
			return true
		}
	}
	return false
}

// --- Orders / Storage Plans ---

func (s *Store) ListOrders() []OrderRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]OrderRecord, len(s.orders))
	copy(out, s.orders)
	return out
}

func (s *Store) AddOrder(o OrderRecord) OrderRecord {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UTC()
	o.ID = newID()
	if o.Currency == "" {
		o.Currency = "USD"
	}
	if o.Status == "" {
		o.Status = "active"
	}
	o.CreatedAt = now
	o.UpdatedAt = now
	s.orders = append([]OrderRecord{o}, s.orders...)
	s.save(filepath.Join(s.dataDir, "orders.json"), s.orders)
	return o
}

func (s *Store) UpdateOrder(id, status, note string) (OrderRecord, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.orders {
		if s.orders[i].ID == id {
			if status != "" {
				s.orders[i].Status = status
			}
			if note != "" {
				s.orders[i].Note = note
			}
			s.orders[i].UpdatedAt = time.Now().UTC()
			s.save(filepath.Join(s.dataDir, "orders.json"), s.orders)
			return s.orders[i], true
		}
	}
	return OrderRecord{}, false
}

func (s *Store) DeleteOrder(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.orders {
		if s.orders[i].ID == id {
			s.orders = append(s.orders[:i], s.orders[i+1:]...)
			s.save(filepath.Join(s.dataDir, "orders.json"), s.orders)
			return true
		}
	}
	return false
}
