import { useEffect, useRef, useState } from "react";
import { api, post } from "./api";
import { Avatar, type AvatarCrop } from "./Avatar";
import type { PhoneContact, PhoneExchange } from "../../src/chat/phone-types";

type Contact = PhoneContact & { unread: number; last: PhoneExchange | null };
type Inbox = { contacts: Contact[]; exchanges: PhoneExchange[] };
export function PhoneIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M11 18h2" />
    </svg>
  );
}
export function Phone({
  id,
  open,
  initialContact,
  initiative,
  onInitiativeHandled,
  onClose,
  onOpenContact,
  model,
  blocked,
  readOnly,
  storyTime,
  mainAvatar,
  onSaved,
  onBusy,
  onUnread,
}: {
  id: number;
  open: boolean;
  initialContact: string | null;
  initiative: {
    exchangeId: number;
    contactKey: string;
    contactName: string;
  } | null;
  onInitiativeHandled: () => void;
  onClose: () => void;
  onOpenContact: (key: string) => void;
  model: string;
  blocked: boolean;
  readOnly: boolean;
  storyTime?: string | null;
  mainAvatar?: { key: string; src?: string | null; crop?: AvatarCrop };
  onSaved: () => void;
  onBusy: (busy: boolean) => void;
  onUnread: (count: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    list = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const [contact, setContact] = useState<string | null>(null),
    [inbox, setInbox] = useState<Inbox>({ contacts: [], exchanges: [] }),
    [drafts, setDrafts] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ name: string; key: string } | null>(
    null,
  );
  const active = useRef(true),
    sendGuard = useRef(false),
    currentContact = useRef<string | null>(null),
    isOpen = useRef(open);
  isOpen.current = open;
  currentContact.current = contact;
  const base = `/api/conversations/${id}/phone`;
  function apply(data: Inbox, key: string | null) {
    setInbox((prev) => ({
      contacts: data.contacts,
      exchanges:
        currentContact.current === key ? data.exchanges : prev.exchanges,
    }));
    onUnread(data.contacts.reduce((n, c) => n + c.unread, 0));
  }
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void api<Inbox>(base, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) apply(data, null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [id]);
  useEffect(() => {
    if (open) {
      setContact(initialContact);
      setError("");
      setNotice(null);
      if (dialog.current && !dialog.current.open) dialog.current.showModal();
    } else if (dialog.current?.open) dialog.current.close();
  }, [open, initialContact]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const url = contact ? `${base}/read` : base;
    void api<Inbox>(url, {
      ...(contact ? post({ contactKey: contact }) : {}),
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) apply(data, contact);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, contact, id]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [inbox.exchanges, contact, sending]);
  useEffect(() => {
    if (!initiative) return;
    const key = initiative.contactKey;
    const controller = new AbortController();
    const reading = isOpen.current && currentContact.current === key;
    void api<Inbox>(reading ? `${base}/read` : base, {
      ...(reading ? post({ contactKey: key }) : {}),
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        apply(data, reading ? key : null);
        if (!reading) setNotice({ name: initiative.contactName, key });
        onInitiativeHandled();
      })
      .catch(() => {
        if (!controller.signal.aborted) onInitiativeHandled();
      });
    return () => controller.abort();
  }, [initiative?.exchangeId]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const selected = inbox.contacts.find((c) => c.key === contact);
  const exchanges = inbox.exchanges.filter((e) => e.contactKey === contact);
  const draft = contact ? (drafts[contact] ?? "") : "";
  async function send() {
    if (
      !contact ||
      !draft.trim() ||
      loading ||
      !selected ||
      blocked ||
      sendGuard.current ||
      readOnly ||
      selected?.archived
    )
      return;
    const key = contact,
      text = draft.trim();
    sendGuard.current = true;
    setSending(true);
    onBusy(true);
    setError("");
    try {
      const data = await api<Inbox & { exchangeId: number }>(
        `${base}/send`,
        post({ contactKey: key, message: text, ...(model ? { model } : {}) }),
      );
      if (active.current) {
        setDrafts((prev) => ({
          ...prev,
          [key]: prev[key]?.trim() === text ? "" : prev[key],
        }));
        apply(data, key);
        if (isOpen.current && currentContact.current === key) {
          const read = await api<Inbox>(
            `${base}/read`,
            post({ contactKey: key }),
          ).catch(() => null);
          if (active.current && read) apply(read, key);
        } else setNotice({ name: selected?.name ?? "Contact", key });
      }
      onSaved();
    } catch (e) {
      if (active.current) setError((e as Error).message);
    } finally {
      sendGuard.current = false;
      onBusy(false);
      if (active.current) setSending(false);
    }
  }
  return (
    <>
      <dialog
        ref={dialog}
        className="phone-dialog"
        aria-label="Téléphone du persona"
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        onClick={(e) => {
          if (e.target === dialog.current) onClose();
        }}
      >
        <div className="phone-device">
          <div className="phone-status">
            <span>{storyTime?.slice(11, 16) || "—:—"}</span>
            <span aria-hidden="true">● ▰</span>
          </div>
          <header className="phone-heading">
            {contact && (
              <button
                type="button"
                className="secondary phone-icon-button"
                aria-label="Retour aux contacts"
                onClick={() => setContact(null)}
              >
                ‹
              </button>
            )}
            {selected && (
              <Avatar
                name={selected.name}
                src={
                  selected.key === mainAvatar?.key ? mainAvatar.src : undefined
                }
                crop={
                  selected.key === mainAvatar?.key ? mainAvatar.crop : undefined
                }
                className="phone-avatar"
              />
            )}
            <div>
              <h2>{contact ? (selected?.name ?? "Contact") : "Messages"}</h2>
              <small>
                {contact ? "Conversation privée" : "Contacts de ce récit"}
              </small>
            </div>
            <button
              type="button"
              className="secondary phone-icon-button"
              aria-label="Fermer le téléphone"
              onClick={onClose}
            >
              ×
            </button>
          </header>
          <div
            ref={list}
            className="phone-content"
            aria-busy={loading || sending}
          >
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {loading ? (
              <p className="muted">Chargement…</p>
            ) : !contact ? (
              <>
                <span className="eyebrow">Répertoire</span>
                {inbox.contacts.map((c) => (
                  <button
                    type="button"
                    className="phone-contact"
                    key={c.key}
                    onClick={() => setContact(c.key)}
                  >
                    <Avatar
                      name={c.name}
                      src={
                        c.key === mainAvatar?.key ? mainAvatar.src : undefined
                      }
                      crop={
                        c.key === mainAvatar?.key ? mainAvatar.crop : undefined
                      }
                      className="phone-avatar"
                    />
                    <span className="phone-contact-text">
                      <strong>{c.name}</strong>
                      <small>
                        {c.archived
                          ? "Archivé · lecture seule"
                          : c.last?.incoming || "Aucun message"}
                      </small>
                    </span>
                    {c.unread > 0 && (
                      <span className="phone-unread">{c.unread}</span>
                    )}
                  </button>
                ))}
              </>
            ) : (
              <>
                {!exchanges.length && (
                  <p className="muted">Aucun message pour le moment.</p>
                )}
                {exchanges.map((e) => (
                  <div className="phone-pair" key={e.id}>
                    {e.outgoing && (
                      <div className="phone-sms outgoing">
                        {e.outgoing}
                        <small>{e.narrativeTime?.slice(11, 16)}</small>
                      </div>
                    )}
                    <div className="phone-sms">
                      {e.incoming}
                      <small>{e.narrativeTime?.slice(11, 16)}</small>
                    </div>
                  </div>
                ))}
                {sending && (
                  <p role="status" className="muted">
                    Réponse en cours…
                  </p>
                )}
              </>
            )}
          </div>
          {contact && !(readOnly || selected?.archived) && (
            <form
              className="phone-compose"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <textarea
                ref={input}
                aria-label="Message privé"
                placeholder="Message privé…"
                maxLength={2000}
                rows={2}
                value={draft}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [contact]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <button
                type="submit"
                className="phone-send"
                aria-label="Envoyer le SMS"
                disabled={
                  blocked || sending || loading || !selected || !draft.trim()
                }
              >
                ↑
              </button>
            </form>
          )}
          <div className="phone-home" aria-hidden="true" />
        </div>
      </dialog>
      {notice && (
        <div className="phone-notice" role="status">
          <PhoneIcon />
          <span>
            <strong>{notice.name}</strong>
            <small>Nouveau SMS privé</small>
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const key = notice.key;
              setNotice(null);
              onOpenContact(key);
            }}
          >
            Lire
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setNotice(null)}
            aria-label="Fermer la notification"
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
