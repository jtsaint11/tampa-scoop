import { useAction } from "convex/react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDirectory } from "@/hooks/useDirectory";
import { cn } from "@/lib/utils";
import { api } from "../../../convex/_generated/api";
import {
  CLAIM_NOTES_MAX,
  type ClaimInput,
  type PublicBusiness,
  validateClaim,
} from "../../../convex/lib/directory";

type FormState = Omit<
  ClaimInput,
  "sourcePageUrl" | "businessId" | "listingSlug"
> & {
  listingSlug: string;
  businessId: string;
};

const EMPTY: FormState = {
  businessName: "",
  businessId: "",
  listingSlug: "",
  contactName: "",
  role: "",
  email: "",
  phone: "",
  websiteOrSocial: "",
  wantQuoteRequests: false,
  notes: "",
  fax: "",
};

const ROLE_SUGGESTIONS = ["Owner", "Co-Owner", "Manager"] as const;

function getClientId(): string {
  try {
    let id = localStorage.getItem("tampa-scoop-client");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("tampa-scoop-client", id);
    }
    return id;
  } catch {
    return "no-storage";
  }
}

const inputCls =
  "w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-base outline-none placeholder:text-muted-foreground/80 focus:border-primary focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-destructive";

function Field({
  id,
  label,
  required,
  hint,
  error,
  optional,
  children,
  className,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
        {required ? (
          <span className="text-sunset-ink"> *</span>
        ) : optional === false ? null : (
          <span className="font-medium text-muted-foreground"> (optional)</span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          className="text-sm font-medium text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function listingFromQuery(
  businesses: PublicBusiness[],
  slug: string,
  id: string,
  name: string,
): PublicBusiness | undefined {
  if (slug) {
    const bySlug = businesses.find(b => b.slug === slug);
    if (bySlug) return bySlug;
  }
  if (id) {
    const byId = businesses.find(b => (b.businessId ?? "") === id);
    if (byId) return byId;
  }
  if (name) {
    const matches = businesses.filter(
      b => b.name.toLowerCase() === name.toLowerCase(),
    );
    if (matches.length === 1) return matches[0];
  }
  return undefined;
}

export function ClaimForm({
  initialSlug = "",
  initialName = "",
  initialId = "",
}: {
  initialSlug?: string;
  initialName?: string;
  initialId?: string;
}) {
  const submitClaim = useAction(api.claims.submitClaim);
  const { businesses, status } = useDirectory();
  const [form, setForm] = useState<FormState>({
    ...EMPTY,
    businessName: initialName,
    listingSlug: initialSlug,
    businessId: initialId,
  });
  const [pickQuery, setPickQuery] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [statusUi, setStatusUi] = useState<"idle" | "sending" | "done">("idle");
  const [banner, setBanner] = useState<string | null>(null);
  const openedAt = useRef(Date.now());
  const appliedListing = useRef(false);

  useEffect(() => {
    if (appliedListing.current || status !== "ready") return;
    const match = listingFromQuery(
      businesses,
      initialSlug,
      initialId,
      initialName,
    );
    if (!match) return;
    appliedListing.current = true;
    setForm(f => ({
      ...f,
      businessName: match.name,
      listingSlug: match.slug,
      businessId: match.businessId ?? "",
    }));
  }, [businesses, status, initialSlug, initialId, initialName]);

  const selected = form.listingSlug
    ? businesses.find(b => b.slug === form.listingSlug)
    : undefined;

  const picks = useMemo(() => {
    const q = pickQuery.trim().toLowerCase();
    const pool = [...businesses].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return pool.slice(0, 8);
    return pool
      .filter(
        b =>
          b.name.toLowerCase().includes(q) ||
          b.slug.includes(q) ||
          (b.businessId ?? "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [businesses, pickQuery]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    if (errors[key])
      setErrors(e => {
        const n = { ...e };
        delete n[key];
        return n;
      });
  };

  const chooseListing = (b: PublicBusiness) => {
    setForm(f => ({
      ...f,
      businessName: b.name,
      listingSlug: b.slug,
      businessId: b.businessId ?? "",
    }));
    setPickQuery("");
    if (errors.businessName)
      setErrors(e => {
        const n = { ...e };
        delete n.businessName;
        return n;
      });
  };

  const clearListing = () => {
    setForm(f => ({
      ...f,
      listingSlug: "",
      businessId: "",
    }));
  };

  const text = (key: keyof FormState) => ({
    id: `c-${key}`,
    name: key,
    value: form[key] as string,
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => set(key, e.target.value as never),
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `c-${key}-error` : undefined,
    className: inputCls,
  });

  const focusFirst = (errs: Record<string, string>) => {
    const first = Object.keys(errs)[0];
    if (first)
      setTimeout(() => document.getElementById(`c-${first}`)?.focus(), 30);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const payload: ClaimInput = {
      ...form,
      sourcePageUrl: window.location.href.split("#")[0],
    };
    const clientErrors = validateClaim(payload);
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      setBanner("Please fix the highlighted fields.");
      focusFirst(clientErrors);
      return;
    }
    setStatusUi("sending");
    try {
      const res = await submitClaim({
        ...payload,
        elapsedMs: Date.now() - openedAt.current,
        clientId: getClientId(),
      });
      if (res.ok) {
        setStatusUi("done");
        return;
      }
      setErrors(res.fieldErrors);
      setBanner(res.message);
      focusFirst(res.fieldErrors);
    } catch {
      setBanner(
        "We couldn't send your request. Please check your connection and try again.",
      );
    }
    setStatusUi("idle");
  };

  if (statusUi === "done") {
    return (
      <div
        className="rounded-2xl border bg-card p-6 text-center"
        data-testid="claim-success"
      >
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
        <h3 className="mt-3 font-heading text-2xl font-semibold">
          Claim request received
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Thanks. We review each claim by hand and will follow up shortly at{" "}
          {form.email.trim()}. Your listing stays as it is until we confirm
          ownership.
        </p>
      </div>
    );
  }

  const notesLeft = CLAIM_NOTES_MAX - form.notes.length;
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6"
      data-testid="claim-form"
      aria-labelledby="claim-heading"
    >
      <h2 id="claim-heading" className="font-heading text-2xl font-semibold">
        Claim this listing
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Tell us you own or manage this business. A person reviews every request
        before a listing is marked Claimed.
      </p>
      {/* Honeypot: hidden from people, tempting to bots. */}
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label htmlFor="c-fax">Fax</label>
        <input
          id="c-fax"
          name="fax"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={form.fax}
          onChange={e => set("fax", e.target.value)}
        />
      </div>
      {banner ? (
        <p
          className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm font-medium text-destructive"
          role="alert"
          data-testid="claim-banner"
        >
          {banner}
        </p>
      ) : null}

      <div className="mt-5 grid gap-4">
        {selected ? (
          <div
            className="rounded-xl border bg-accent/60 px-3.5 py-3"
            data-testid="claim-selected-listing"
          >
            <p className="text-xs font-bold tracking-[0.1em] text-muted-foreground uppercase">
              Listing
            </p>
            <p className="mt-1 font-semibold">{selected.name}</p>
            <p className="text-sm text-muted-foreground">
              {selected.category}
              {selected.businessId ? ` · ${selected.businessId}` : ""}
            </p>
            <button
              type="button"
              className="mt-2 text-sm font-semibold text-primary hover:underline"
              onClick={clearListing}
            >
              Not this listing?
            </button>
          </div>
        ) : (
          <div className="grid gap-3">
            <Field
              id="c-pick"
              label="Find your listing"
              optional={false}
              hint="Search the directory, or type the business name below if it isn't listed yet."
            >
              <input
                id="c-pick"
                name="pick"
                value={pickQuery}
                onChange={e => setPickQuery(e.target.value)}
                className={inputCls}
                placeholder="Search by business name"
                autoComplete="off"
              />
            </Field>
            {status === "ready" && picks.length ? (
              <ul
                className="max-h-48 overflow-auto rounded-lg border bg-background"
                data-testid="claim-listing-picks"
              >
                {picks.map(b => (
                  <li key={b.slug}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-accent"
                      onClick={() => chooseListing(b)}
                    >
                      <span className="font-semibold">{b.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {b.category}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}

        <Field
          id="c-businessName"
          label="Business Name"
          required
          error={errors.businessName}
        >
          <input
            {...text("businessName")}
            autoComplete="organization"
            onChange={e => {
              const value = e.target.value;
              setForm(f => ({
                ...f,
                businessName: value,
                listingSlug:
                  selected && value === selected.name ? f.listingSlug : "",
                businessId:
                  selected && value === selected.name ? f.businessId : "",
              }));
              if (errors.businessName)
                setErrors(err => {
                  const n = { ...err };
                  delete n.businessName;
                  return n;
                });
            }}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="c-contactName"
            label="Contact Name"
            required
            error={errors.contactName}
          >
            <input {...text("contactName")} autoComplete="name" />
          </Field>
          <Field
            id="c-role"
            label="Role"
            error={errors.role}
            hint="Owner, Co-Owner, Manager, or another title."
          >
            <input
              {...text("role")}
              list="c-role-suggestions"
              autoComplete="organization-title"
              placeholder="Owner"
            />
            <datalist id="c-role-suggestions">
              {ROLE_SUGGESTIONS.map(r => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="c-email" label="Email" required error={errors.email}>
            <input
              {...text("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
            />
          </Field>
          <Field id="c-phone" label="Phone" error={errors.phone}>
            <input
              {...text("phone")}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(813) 555-1234"
            />
          </Field>
        </div>
        <Field
          id="c-websiteOrSocial"
          label="Website or Instagram/Social"
          error={errors.websiteOrSocial}
          hint="Helps us confirm you represent this business."
        >
          <input
            {...text("websiteOrSocial")}
            inputMode="url"
            autoComplete="url"
            placeholder="https:// or @yourbusiness"
          />
        </Field>
        <label className="flex items-start gap-2.5 text-sm">
          <input
            id="c-wantQuoteRequests"
            type="checkbox"
            checked={form.wantQuoteRequests}
            onChange={e => set("wantQuoteRequests", e.target.checked)}
            className="mt-0.5 size-4 accent-[var(--primary)]"
          />
          <span>Also enable free quote requests on my listing</span>
        </label>
        <Field
          id="c-notes"
          label="Updates or Notes"
          error={errors.notes}
          hint="Hours, phone, address, or anything else we should correct."
        >
          <textarea
            {...text("notes")}
            rows={4}
            maxLength={CLAIM_NOTES_MAX}
            placeholder="e.g. New phone number, updated hours, or a better website link."
          />
          <span
            className={cn(
              "self-end text-xs",
              notesLeft < 50 ? "text-sunset-ink" : "text-muted-foreground",
            )}
          >
            {notesLeft} characters left
          </span>
        </Field>
      </div>

      <button
        type="submit"
        disabled={statusUi === "sending"}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-sunset px-6 py-3 font-bold text-sunset-foreground shadow-sm transition hover:brightness-110 disabled:opacity-70"
      >
        {statusUi === "sending" ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Sending…
          </>
        ) : (
          "Submit claim request"
        )}
      </button>
      <p className="mt-3 text-xs text-muted-foreground">
        Free. We never sell your details. Claiming does not change the listing
        until we verify ownership.
      </p>
    </form>
  );
}
