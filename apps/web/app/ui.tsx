/** Small server-rendered building blocks shared across pages. */

export function PageHead({
	title,
	aside,
	as: Heading = "h1",
}: {
	title: React.ReactNode;
	aside?: React.ReactNode;
	/** A page has one h1; a second head on it is an h2 that looks the same. */
	as?: "h1" | "h2";
}) {
	return (
		<div className="page-head">
			<Heading>{title}</Heading>
			{aside ? <span className="muted">{aside}</span> : null}
		</div>
	);
}

export function Empty({
	title,
	hint,
	action,
	picture,
}: {
	title: string;
	hint?: string | undefined;
	/** A small drawing above the words (apps/web/lib/tips.ts); decoration. */
	picture?: string | undefined;
	/** Somewhere to go from nothing: a link, shown as a button. */
	action?: { href: string; label: string } | undefined;
}) {
	return (
		<div className="empty">
			{picture ? <Drawing src={picture} /> : null}
			<strong>{title}</strong>
			{hint ? <span>{hint}</span> : null}
			{action ? (
				<a className="btn" href={action.href}>
					{action.label}
				</a>
			) : null}
		</div>
	);
}

/**
 * One of the small drawings (apps/web/lib/tips.ts). Decoration: the words
 * beside it say everything, so it has no text of its own. `lead` is for the
 * one beside a page's first words, which is in view from the start.
 */
export function Drawing({
	src,
	lead = false,
}: {
	src: string;
	lead?: boolean;
}) {
	return (
		<img
			className={lead ? "tip-picture page-picture" : "tip-picture"}
			src={src}
			alt=""
			{...(lead ? {} : { loading: "lazy" as const })}
			decoding="async"
			width={320}
			height={320}
		/>
	);
}

/**
 * A long form's one Save: stuck to the bottom of the screen, full width, for
 * as long as any of the form is in view, and under the last field after.
 */
export function SaveBar({ label }: { label: string }) {
	return (
		<div className="save-bar">
			<button type="submit">{label}</button>
		</div>
	);
}

export function Callout({
	children,
	tone = "info",
}: {
	children: React.ReactNode;
	tone?: "info" | "warn";
}) {
	return (
		<p className={`callout${tone === "warn" ? " callout-warn" : ""}`}>
			{children}
		</p>
	);
}
