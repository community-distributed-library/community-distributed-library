import { Callout, SaveBar } from "../../ui.tsx";
import type { Locale, Strings } from "../../../lib/i18n.ts";
import type { Vocab } from "../../tags.tsx";
import {
	ConditionButtons,
	LendingCard,
	NoteCard,
	TagFold,
} from "../copy-form.tsx";
import { PhotosPicker } from "./photos-picker.tsx";

/**
 * Adding a thing to a library of things: what it is and how many, then the
 * owner's own details about this one (brand, what comes with it, what the
 * borrower brings). Each thing is its own entry; nothing is looked up.
 */
export function ThingForm({
	t,
	vocab,
	locale,
	count,
	loanDaysDefault,
}: {
	t: Strings;
	vocab: Vocab;
	locale: Locale;
	count: number;
	/** What an empty loan length means: the owner's own, else the library's. */
	loanDaysDefault: string;
}) {
	const text = (
		name: string,
		label: string,
		placeholder: string,
		max: number,
	) => (
		<>
			<label htmlFor={name}>{label}</label>
			<input
				id={name}
				name={name}
				type="text"
				dir="auto"
				maxLength={max}
				placeholder={placeholder}
			/>
		</>
	);
	return (
		<form action="/api/copies" method="post" encType="multipart/form-data">
			<input type="hidden" name="kind" value="thing" />
			<input type="hidden" name="n" value={count} />
			<p className="form-key">{t.requiredKey}</p>
			<div className="form-cards">
				<section className="form-card">
					<h2>{t.cardBook}</h2>
					<div>
						<label htmlFor="name">{t.thingName}</label>
						<input
							id="name"
							name="name"
							type="text"
							dir="auto"
							maxLength={120}
							required
							placeholder={t.thingNamePlaceholder}
						/>
					</div>
					<div>
						<label htmlFor="quantity">{t.quantity}</label>
						<input
							id="quantity"
							name="quantity"
							type="number"
							min={1}
							max={500}
							defaultValue={1}
							dir="ltr"
							aria-describedby="quantity-hint"
						/>
						<p className="muted" id="quantity-hint">
							{t.quantityHint}
						</p>
					</div>
					<div>
						<p className="picker-label">{t.photos}</p>
						<PhotosPicker
							max={4}
							labels={{
								add: t.photosAdd,
								remove: t.photosRemove,
								zoom: t.coverZoom,
								hint: t.photosHint,
								main: t.photosMain,
								keep: t.photosKeep,
								earlier: t.photosEarlier,
								later: t.photosLater,
								room: {
									none: t.photosRoomNone,
									one: t.photosRoomOne,
									many: t.photosRoomMany,
								},
							}}
						/>
					</div>
					<ConditionButtons t={t} selected="good" />
					<div className="card-rows">
						<TagFold t={t} vocab={vocab} locale={locale} selected={[]} things />
						<details className="fold-row">
							<summary>
								<span>{t.thingDetails}</span>
								<span
									className="fold-value"
									dir="auto"
									data-live
									data-none={t.foldNone}
								>
									{t.foldNone}
								</span>
							</summary>
							<div className="fold-body thing-details">
								<Callout tone="warn">{t.thingSafety}</Callout>
								{text("brand", t.brand, t.brandPlaceholder, 80)}
								{text("model", t.model, t.modelPlaceholder, 80)}
								{text("included", t.included, t.includedPlaceholder, 300)}
								{text("needs", t.needs, t.needsPlaceholder, 300)}
								{text("care", t.care, t.carePlaceholder, 300)}
								<label htmlFor="link">{t.productLink}</label>
								<input
									id="link"
									name="link"
									type="url"
									dir="ltr"
									maxLength={500}
									inputMode="url"
									placeholder={t.productLinkPlaceholder}
								/>
							</div>
						</details>
					</div>
				</section>
				<NoteCard t={t} note={null} placeholder={t.thingNotePlaceholder} />
				{/* A thing is never passed straight on: no switch for it. */}
				<LendingCard
					t={t}
					choice="lendable"
					loanDays={null}
					loanDaysDefault={loanDaysDefault}
					relay={null}
				/>
			</div>

			<SaveBar label={t.save} />
		</form>
	);
}
