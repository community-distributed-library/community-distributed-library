import type { Locale, Strings } from "../../lib/i18n.ts";
import { TagPicker, type Vocab } from "../tags.tsx";
import { Tipped } from "../tip.tsx";
import type { LendingChoice } from "../../lib/lending-choice.ts";

/**
 * The pieces a copy's form is made of, adding or editing.
 *
 * The Lending card, adding or editing: one question for
 * core's two fields (giving away is lending where the borrower keeps it),
 * then what matters only while it is lent, shown only for Lend it.
 */
export function LendingCard({
	t,
	choice,
	was,
	locked = false,
	loanDays,
	loanDaysDefault,
	relay,
}: {
	t: Strings;
	choice: LendingChoice;
	/** Editing: the answer shown, so the save sends only what changed. */
	was?: LendingChoice;
	/** Out on loan: the question waits until it is back. */
	locked?: boolean;
	loanDays: number | null;
	/** What an empty loan length means: the owner's own, else the library's. */
	loanDaysDefault: string;
	/** Passing on, ticked or not; null where it never applies (a set, a thing). */
	relay: boolean | null;
}) {
	return (
		<section className="form-card">
			<h2>{t.cardLending}</h2>
			<fieldset className="choice-rows">
				<legend className="sr-only">{t.cardLending}</legend>
				<div>
					{(
						[
							["lendable", t.choiceLend, t.choiceLendHint],
							["paused", t.choicePaused, t.choicePausedHint],
							["reference", t.choiceReference, t.choiceReferenceHint],
							["gift", t.choiceGift, t.choiceGiftHint],
						] as const
					).map(([value, name, hint]) => (
						<label key={value}>
							<input
								type="radio"
								name="lending"
								value={value}
								defaultChecked={choice === value}
								disabled={locked}
							/>
							<span className="choice-name">{name}</span>
							<span className="choice-hint">{hint}</span>
						</label>
					))}
				</div>
			</fieldset>
			<Tipped id="gift" t={t} action={false} />
			{locked ? <p className="muted">{t.copyLockedHint}</p> : null}
			{was ? <input type="hidden" name="lendingWas" value={was} /> : null}
			<div className="card-rows lend-only">
				<details className="fold-row">
					<summary>
						<span>{t.loanLength}</span>
						<span
							className="fold-value"
							data-live
							data-none={loanDaysDefault}
							data-one={t.loanLengthDays(1)}
							data-many={t.loanLengthDays(2).replace("2", "{n}")}
						>
							{loanDays ? t.loanLengthDays(loanDays) : loanDaysDefault}
						</span>
					</summary>
					<div className="fold-body">
						<label htmlFor="loanDays">{t.loanDays}</label>
						<input
							id="loanDays"
							name="loanDays"
							type="number"
							min={1}
							max={90}
							defaultValue={loanDays ?? ""}
							placeholder={loanDaysDefault}
						/>
					</div>
				</details>
				{relay === null ? null : (
					<label className="switch-row">
						<span>{t.relay}</span>
						<input
							name="relayAllowed"
							type="checkbox"
							role="switch"
							value="on"
							defaultChecked={relay}
						/>
					</label>
				)}
			</div>
		</section>
	);
}

/** A folded row on its own: the note for borrowers, adding or editing. */
export function NoteCard({
	t,
	note,
	placeholder,
}: {
	t: Strings;
	note: string | null;
	placeholder?: string;
}) {
	return (
		<div className="form-card folds">
			<details className="fold-row">
				<summary>
					<span>{t.noteForBorrowers}</span>
					<span
						className="fold-value"
						dir="auto"
						data-live
						data-none={t.foldNone}
					>
						{note || t.foldNone}
					</span>
				</summary>
				<div className="fold-body">
					<label htmlFor="note" className="sr-only">
						{t.noteForBorrowers}
					</label>
					<input
						id="note"
						name="note"
						type="text"
						dir="auto"
						maxLength={280}
						defaultValue={note ?? ""}
						placeholder={placeholder}
					/>
				</div>
			</details>
		</div>
	);
}

/** Condition: four short answers, one tap each. */
export function ConditionButtons({
	t,
	selected,
}: {
	t: Strings;
	selected: string;
}) {
	return (
		<fieldset className="choice-buttons">
			<legend>{t.condition}</legend>
			<div>
				{(["new", "good", "worn", "fragile"] as const).map((value) => (
					<label key={value}>
						<input
							type="radio"
							name="condition"
							value={value}
							defaultChecked={selected === value}
						/>
						<span>{t.conditionName(value)}</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}

/** Tags (a thing's category), folded, showing the chosen ones. */
export function TagFold({
	t,
	vocab,
	locale,
	selected,
	things = false,
}: {
	t: Strings;
	vocab: Vocab;
	locale: Locale;
	selected: string[];
	things?: boolean;
}) {
	const chosen = vocab.tags.filter((tag) => selected.includes(tag.slug));
	const summary = chosen.length
		? chosen
				.slice(0, 2)
				.map((tag) => tag.label)
				.join(", ") + (chosen.length > 2 ? ` +${chosen.length - 2}` : "")
		: t.foldNone;
	return (
		<details className="fold-row">
			<summary>
				<span>{things ? t.categoryLegend : t.foldTags}</span>
				<span className="fold-value" data-live data-none={t.foldNone}>
					{summary}
				</span>
			</summary>
			<div className="fold-body">
				<TagPicker
					vocab={vocab}
					locale={locale}
					selected={selected}
					legend={things ? t.categoryLegend : t.tagsLegend}
				/>
			</div>
		</details>
	);
}
