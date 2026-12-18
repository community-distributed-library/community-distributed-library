import type { WishlistResponse } from "@cdl/contracts";
import { core } from "../../lib/core.ts";
import { strings } from "../../lib/i18n.ts";
import { signedOut } from "../../lib/session.ts";
import { requireProfile } from "../../lib/profile.ts";
import { libraryType } from "../../lib/library-type.ts";
import { tipPicture } from "../../lib/tips.ts";
import { Empty, PageHead } from "../ui.tsx";
import { WorkCard } from "../copy-card.tsx";
import { titled } from "../../lib/page-title.ts";
import { readerLocale } from "../../lib/reader-locale.ts";

export const generateMetadata = titled((t) => t.wishlist);

/**
 * The books a member wants to read, kept from their pages. The ones on a
 * shelf here look as they do when browsing; the rest wait for a copy.
 */
export default async function WishlistPage() {
	await requireProfile();
	const locale = await readerLocale();
	const t = strings(locale);
	const { status, body } = await core<WishlistResponse>("/v1/me/wishlist");
	if (status === 401) signedOut(status);
	const results = status === 200 ? body.results : [];
	const withoutCopies = status === 200 ? body.withoutCopies : [];

	return (
		<main>
			<PageHead title={t.wishlist} />
			{results.length || withoutCopies.length ? (
				<p className="muted">{t.wishlistHint}</p>
			) : (
				<Empty
					picture={tipPicture("waiting", libraryType())}
					title={t.wishlistEmpty}
					hint={t.wishlistEmptyHint}
					action={{ href: "/", label: t.emptyBrowse }}
				/>
			)}
			{results.length ? (
				<div className="grid" id="listing">
					{results.map((listing) => (
						<WorkCard
							key={listing.work.id}
							listing={listing}
							locale={locale}
							t={t}
						/>
					))}
				</div>
			) : null}
			{withoutCopies.length ? (
				<section>
					<h2>{t.wishlistWithoutCopies}</h2>
					<ul className="hooks">
						{withoutCopies.map((work) => (
							<li key={work.id}>
								<div>
									<a href={`/works/${work.id}`}>
										<bdi>
											<strong>{work.title}</strong>
										</bdi>
									</a>
									<div className="muted">
										<bdi>{work.authors.join(", ")}</bdi>
									</div>
								</div>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</main>
	);
}
