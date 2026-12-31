package events

import (
	"context"
	"sync"
)

// Handler processes a single event envelope asynchronously.
type Handler func(ctx context.Context, env Envelope) error

// Publisher emits events to the durable bus (e.g., NATS JetStream, Redis Streams, or MemoryBus).
type Publisher interface {
	Publish(ctx context.Context, env Envelope) error
}

// OutboxRecord represents a DB row persisted in the same transaction as the file upload.
// A background relay reads unpublished rows and forwards them to Publisher.
type OutboxRecord struct {
	ID          int64
	Envelope    Envelope
	Published   bool
	Attempts    int
	LastError   string
}

// MemoryBus is a lock-safe, non-blocking in-process event bus with built-in
// loop-prevention and per-consumer content-hash deduplication.
type MemoryBus struct {
	mu          sync.RWMutex
	subscribers map[AppName][]Handler
	seen        map[string]struct{}
	deadLetter  []Envelope
}

// NewMemoryBus creates a new in-process bus for local development and tests.
func NewMemoryBus() *MemoryBus {
	return &MemoryBus{
		subscribers: make(map[AppName][]Handler),
		seen:        make(map[string]struct{}),
	}
}

// Subscribe registers an async consumer handler for the specified app.
func (b *MemoryBus) Subscribe(app AppName, h Handler) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.subscribers[app] = append(b.subscribers[app], h)
}

// Publish dispatches an envelope to all eligible consumers without holding locks
// during handler execution (preventing re-entrant deadlocks).
func (b *MemoryBus) Publish(ctx context.Context, env Envelope) error {
	if env.HopCount > MaxHopCount {
		b.mu.Lock()
		b.deadLetter = append(b.deadLetter, env)
		b.mu.Unlock()
		return nil
	}

	type dispatch struct {
		app AppName
		fn  Handler
	}
	var targets []dispatch

	b.mu.Lock()
	for app, handlers := range b.subscribers {
		if !env.ShouldProcess(app) {
			continue
		}
		key := env.DedupKey(app)
		if _, dup := b.seen[key]; dup {
			continue
		}
		b.seen[key] = struct{}{}
		for _, fn := range handlers {
			targets = append(targets, dispatch{app: app, fn: fn})
		}
	}
	b.mu.Unlock()

	for _, t := range targets {
		if err := t.fn(ctx, env); err != nil {
			return err
		}
	}
	return nil
}

// DeadLetters returns events dropped for exceeding MaxHopCount.
func (b *MemoryBus) DeadLetters() []Envelope {
	b.mu.RLock()
	defer b.mu.RUnlock()
	out := make([]Envelope, len(b.deadLetter))
	copy(out, b.deadLetter)
	return out
}
