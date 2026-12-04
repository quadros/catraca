CREATE TABLE tickets (
  id            text PRIMARY KEY,
  event_id      text NOT NULL REFERENCES events(id),
  user_id       text REFERENCES users(id),
  buyer_email   text NOT NULL,
  channel       text NOT NULL CHECK (channel IN ('web', 'partner')),
  code          text NOT NULL UNIQUE,
  status        text NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  price_cents   integer NOT NULL CHECK (price_cents > 0),
  checked_in_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tickets_event_status_idx ON tickets (event_id, status);
CREATE INDEX tickets_user_idx ON tickets (user_id);

CREATE TABLE gateway_charges (
  id           text PRIMARY KEY,
  ticket_id    text NOT NULL UNIQUE REFERENCES tickets(id),
  card_last4   text NOT NULL,
  outcome      text NOT NULL CHECK (outcome IN ('approved', 'declined')),
  respond_at   timestamptz NOT NULL,
  delivered_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX gateway_charges_due_idx ON gateway_charges (respond_at) WHERE delivered_at IS NULL;
