-- Realtime push: wake SSE listeners the instant an event lands.
-- Payload = NEW.id ONLY (hint). Listeners re-read authoritative rows via
-- read_events(since) — notify payloads are never trusted as data.
create or replace function events_notify() returns trigger as $$
begin
  perform pg_notify('outchoke_events', new.id::text);
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_events_notify on events;
create trigger trg_events_notify
after insert on events
for each row execute function events_notify();
