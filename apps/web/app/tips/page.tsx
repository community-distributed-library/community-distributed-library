import { strings } from "../../lib/i18n.ts";
import { titled } from "../../lib/page-title.ts";
import { requireProfile } from "../../lib/profile.ts";
import { readerLocale } from "../../lib/reader-locale.ts";
import { TIPS, tipIds } from "../../lib/tips.ts";
import { TipPicture } from "../tip.tsx";
import { PageHead } from "../ui.tsx";

export const generateMetadata = titled((t) => t.tipsMenu);

/**
 * Every tip on one page: the same words a member meets behind the small
 * button next to a feature. Each is a card that opens (a `details`, so it
 * opens without script): shut, the page is a list of what can be done, short
 * enough to see whole. A member sent here from a tip's sheet finds that one
 * open (`?open=`). Without dates: a tip is found when it is needed, not
 * announced.
 */
export default async function TipsPage({
	searchParams,
}: {
	searchParams: Promise<{ open?: string }>;
}) {
	const { open } = await searchParams;
	await requireProfile();
	const t = strings(await readerLocale());

	return (
		<main className="narrow tips" style={{ maxInlineSize: "34rem" }}>
			<PageHead title={t.tipsMenu} />
			<p className="muted">{t.tipsLede}</p>
			<div className="tip-cards">
				{tipIds.map((id) => {
					const tip = t.tips[id];
					return (
						<details className="tip" id={id} key={id} open={open === id}>
							<summary>
								<h2>{tip.title}</h2>
							</summary>
							<TipPicture id={id} />
							{tip.body.map((line) => (
								<p key={line}>{line}</p>
							))}
							<p>
								<a href={TIPS[id]}>{tip.action}</a>
							</p>
						</details>
					);
				})}
			</div>
			<p className="muted tips-more">
				<a href="/help">{t.helpMenu}</a>
			</p>
		</main>
	);
}
