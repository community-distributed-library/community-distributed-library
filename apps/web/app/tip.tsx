import type { ReactNode } from "react";
import { Info } from "@phosphor-icons/react/dist/ssr/Info";
import type { Strings } from "../lib/i18n.ts";
import { libraryType } from "../lib/library-type.ts";
import { TIPS, tipPicture, type TipId } from "../lib/tips.ts";

const sheetId = (id: TipId) => `tip-${id}`;

/**
 * A tip's drawing, small. Decoration: the words say it all, so it has no
 * text of its own. Lazy, so a shut sheet or card costs nothing.
 */
export function TipPicture({ id }: { id: TipId }) {
	return (
		<img
			className="tip-picture"
			src={tipPicture(id, libraryType())}
			alt=""
			loading="lazy"
			decoding="async"
			width={320}
			height={320}
		/>
	);
}

/**
 * The small button that opens a tip, next to the feature the tip is about.
 * It opens the sheet by itself (a popover), so it works without script.
 * `labelled` shows the tip's title beside the icon, where no line of the
 * page already says what it is about.
 */
export function TipButton({
	id,
	t,
	labelled = false,
}: {
	id: TipId;
	t: Strings;
	labelled?: boolean;
}) {
	const { title } = t.tips[id];
	return (
		<button
			type="button"
			className={labelled ? "tip-button tip-labelled" : "tip-button"}
			popoverTarget={sheetId(id)}
			{...(labelled ? {} : { "aria-label": title, title })}
		>
			<Info size={18} aria-hidden="true" />
			{labelled ? <span>{title}</span> : null}
		</button>
	);
}

/**
 * The tip itself, over the page: the member reads it and is back where they
 * were. `action` is left out where the tip's link would lead to the page it
 * is already on.
 */
export function TipSheet({
	id,
	t,
	action = true,
}: {
	id: TipId;
	t: Strings;
	action?: boolean;
}) {
	const tip = t.tips[id];
	const sheet = sheetId(id);
	return (
		<div
			id={sheet}
			popover="auto"
			className="sheet tip-sheet"
			role="dialog"
			aria-labelledby={`${sheet}-title`}
		>
			<div className="tip-head">
				<TipPicture id={id} />
				<h2 id={`${sheet}-title`}>{tip.title}</h2>
			</div>
			{tip.body.map((line) => (
				<p key={line}>{line}</p>
			))}
			<div className="sheet-actions">
				{action ? (
					<a className="btn" href={TIPS[id]}>
						{tip.action}
					</a>
				) : null}
				<a className="btn secondary" href={`/tips?open=${id}#${id}`}>
					{t.tipsAll}
				</a>
				<button
					type="button"
					className="secondary"
					popoverTarget={sheet}
					popoverTargetAction="hide"
				>
					{t.tipClose}
				</button>
			</div>
		</div>
	);
}

/**
 * A line of the page that has a tip behind it: the line, the button after
 * it, and the sheet beside them (a sheet cannot sit inside a paragraph).
 */
export function Tipped({
	id,
	t,
	children,
	className = "muted",
	action,
}: {
	id: TipId;
	t: Strings;
	children?: ReactNode;
	className?: string;
	action?: boolean;
}) {
	return (
		<>
			<p className={`${className} tipped`}>
				{children}
				{/* No break: the button never starts a line alone. */}
				{children ? "\u00A0" : null}
				<TipButton id={id} t={t} labelled={!children} />
			</p>
			<TipSheet id={id} t={t} {...(action === undefined ? {} : { action })} />
		</>
	);
}
