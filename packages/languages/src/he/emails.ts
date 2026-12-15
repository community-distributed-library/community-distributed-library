import type { Emails, Words } from "../en/emails.ts";

const quoted = (title: string) => `«${title}»`;

/** The noun for what this library lends, with its article. */
const the = (things: boolean) => (things ? "הפריט" : "הספר");

/** What happens after a gift's pause, for the new owner; the date may move. */
const afterPause = (noun: string, waiting: boolean | undefined) =>
	waiting
		? `${noun} יישאר אצלכם 30 יום ואז יחזור למדף הספרייה, כי שכנים מחכים לו. אם צריך עוד זמן, אפשר לדחות את המועד בעמוד שלו.`
		: `${noun} יישאר אצלכם 30 יום ואז יחזור למדף הספרייה. אם צריך עוד זמן, אפשר לדחות את המועד, או לשמור אותו לעצמכם, בעמוד שלו.`;

export const emails: Emails = {
	magic_link: ({ expiresInMinutes }) => ({
		subject: "קישור הכניסה שלך לספריית הקהילה",
		lead: "לחצו כדי להיכנס:",
		code: "נפתח באפליקציה אחרת? הקלידו את הקוד הזה במקום שבו ביקשתם. אל תמסרו אותו לאיש:",
		tail: `תקף ל־${expiresInMinutes} דקות ולשימוש אחד. הגיע לספאם? סמנו "לא ספאם". לא ביקשתם? אפשר להתעלם.`,
	}),

	invite_joined: ({ memberName }) => ({
		subject: `${memberName} הצטרפו לספרייה בזכותכם`,
		lead: `${memberName} נענו להזמנה שלכם, ועכשיו הם חלק מהספרייה.`,
		tail: "כדאי לומר להם שלום בעצמכם, באותה דרך שבה שלחתם את ההזמנה: פנים מוכרות עוזרות להתחיל. ההזמנות שלכם מחכות בעמוד ההגדרות.",
	}),

	push_test: () => ({
		subject: "ההתראות עובדות",
		lead: "כך ייראו התראות מהספרייה במכשיר הזה.",
		tail: "",
	}),

	invitation: ({ inviterName, communityName, expiresInDays, things }) => ({
		subject: `הזמנה ל${communityName} מ${inviterName}`,
		lead: things
			? "ספרייה שכונתית שבה שכנים משאילים זה לזה דברים: כלים, ציוד ומה שעוד יש להם. לחצו על הקישור כדי להצטרף:"
			: "ספרייה שכונתית שבה שכנים משאילים זה לזה ספרים. לחצו על הקישור כדי להצטרף:",
		tail: `הקישור תקף ל־${expiresInDays} ימים ולשימוש אחד, והוא גם מכניס אתכם. אם ההודעה הגיעה לספאם, סמנו אותה כ"לא ספאם" והוסיפו אותנו לאנשי הקשר. אם לא ציפיתם לה, אפשר להתעלם.`,
	}),

	loan_request: ({ borrowerName, bookTitle, note, relay, away, things }) => {
		const later = away
			? "\n\nאתם בחופשה, ולכן לא מוצעים מועדי מסירה בימי החופשה. אם תאשרו, תיפגשו אחרי שתחזרו."
			: "";
		const said = note ? `\n\n“${note}”` : "";
		const passing = relay
			? things
				? "\n\nהפריט כרגע אצל שואל/ת אחר/ת; אם תאשרו, הוא יעבור ישירות הלאה במקום לחזור אליכם קודם."
				: "\n\nהספר כרגע אצל קורא/ת אחר/ת; אם תאשרו, הוא יעבור ישירות הלאה במקום לחזור אליכם קודם."
			: "";
		return {
			subject: `${borrowerName} רוצה לשאול את ${quoted(bookTitle)}`,
			lead: `${borrowerName} מבקש/ת לשאול את ${quoted(bookTitle)}.${said}${passing}${later}`,
			tail: "אשרו או דחו בעמוד ההשאלות. אין חובה להסביר.",
		};
	},

	loan_decision: ({ bookTitle, lenderName, accepted }) =>
		accepted
			? {
					subject: `${quoted(bookTitle)} — ${lenderName} אישר/ה`,
					lead: `${lenderName} אישר/ה את בקשתכם לשאול את ${quoted(bookTitle)}. הספר שמור לכם.`,
					tail: "השלב הבא: לתאם מסירה בעמוד ההשאלות.",
				}
			: {
					subject: `${quoted(bookTitle)} — לא הפעם`,
					lead: `${lenderName} לא יכול/ה להשאיל את ${quoted(bookTitle)} כרגע.`,
					tail: "אולי יש עותק אחר בסביבה.",
				},

	loan_message: ({ fromName, bookTitle, body }) => ({
		subject: `${fromName} על ${quoted(bookTitle)}`,
		lead: `${fromName} כתב/ה על ${quoted(bookTitle)}:\n\n“${body}”`,
		tail: "אפשר להשיב בעמוד ההשאלה.",
	}),

	loan_nudge: ({ fromName, bookTitle, stage, days }) => {
		const book = quoted(bookTitle);
		return {
			subject: `תזכורת על ${book}`,
			lead: {
				answer: `${fromName} עדיין מחכה לתשובה על ${book}.`,
				handoff: `${fromName} מזכיר/ה: ${book} מאושר — נשאר לתאם מסירה.`,
				due: `${fromName} מזכיר/ה: ${book} להחזרה בעוד ${days} ימים.`,
				overdue: `${fromName} מזכיר/ה: ${book} באיחור של ${days} ימים.`,
			}[stage],
			tail: "אפשר להשיב בעמוד ההשאלה.",
		};
	},

	loan_reminder: ({ otherName, bookTitle, stage, days }) => {
		const book = quoted(bookTitle);
		return {
			subject: {
				unanswered: `בקשה ממתינה: ${book}`,
				due_soon: `להחזרה בקרוב: ${book}`,
				overdue: `באיחור: ${book}`,
			}[stage],
			lead: {
				unanswered: `${otherName} ביקש/ה לשאול את ${book} לפני ${days} ימים ועדיין מחכה לתשובה.`,
				due_soon: `${book} של ${otherName} להחזרה בעוד ${days} ימים.`,
				overdue: `${book} של ${otherName} באיחור של ${days} ימים.`,
			}[stage],
			tail: "תזכורת אוטומטית מהספרייה. אפשר להשיב בעמוד ההשאלה.",
		};
	},

	librarian_digest: ({ items }) => {
		const lines = items
			.map(
				(item) =>
					`${quoted(item.bookTitle)} — ${item.borrowerName} שאל/ה מ־${item.lenderName}, באיחור של ${item.daysOverdue} ימים`,
			)
			.join("\n");
		return {
			subject: `השאלות שצריכות תשומת לב (${items.length})`,
			lead: `ההשאלות האלה עברו את קו ה־14 יום:\n\n${lines}`,
			tail: "אין קנסות ואין חסימות — רק שיחה. הרשימה בעמוד הניהול.",
		};
	},

	loan_give: ({
		bookTitle,
		otherName: name,
		stage,
		by,
		note,
		waiting,
		things,
	}): Words => {
		const noun = the(things);
		const item = quoted(bookTitle);
		const said = note ? `\n\n“${note}”` : "";
		const done = "בעמוד ההשאלה אפשר לראות מה קרה.";
		switch (stage) {
			case "proposed":
				return by === "borrower"
					? {
							subject: `${name} רוצה לשמור את ${item}`,
							lead: `${name} שואל/ת אם אפשר לשמור את ${item} במקום להחזיר.${said}`,
							tail: "עונים בעמוד ההשאלה. תשובה שלילית לא משנה דבר: ההשאלה נמשכת.",
						}
					: {
							subject: `${name} מציע/ה לכם לשמור את ${item}`,
							lead: `${name} מציע/ה שתשמרו את ${item} ולא תחזירו.${said}`,
							tail: "עונים בעמוד ההשאלה. תשובה שלילית לא משנה דבר: ההשאלה נמשכת.",
						};
			case "agreed":
				return by === "borrower"
					? {
							subject: `${item} שלכם`,
							lead: `${name} הסכים/ה: ${item} שלכם, אין צורך להחזיר.`,
							tail: afterPause(noun, waiting),
						}
					: {
							subject: `${name} ישמור/תשמור את ${item}`,
							lead: `${name} קיבל/ה את ההצעה: ${item} נשאר אצלו/ה ולא יוחזר.`,
							tail: done,
						};
			case "declined":
				return by === "borrower"
					? {
							subject: `${name} מבקש/ת את ${item} בחזרה`,
							lead: `${name} מעדיף/ה לקבל את ${item} בחזרה.`,
							tail: "ההשאלה נמשכת כרגיל. אפשר לשאול שוב בהמשך.",
						}
					: {
							subject: `${name} יחזיר/תחזיר את ${item}`,
							lead: `${name} מעדיף/ה להחזיר את ${item}.`,
							tail: "ההשאלה נמשכת כרגיל. אפשר להציע שוב בהמשך.",
						};
			case "queued":
				return {
					subject: `${item} ניתן במתנה, אתם ברשימת ההמתנה`,
					lead: `${item}, שביקשתם, ניתן במתנה לשכן/ה שהיה אצלו/ה, ולכן הבקשה נסגרה. אתם עכשיו ברשימת ההמתנה של ${noun}.`,
					tail: `המקום נשמר לפי המועד שבו ביקשתם. כש${noun} יחזור למדף הספרייה תקבלו הצעה.`,
				};
		}
	},

	shelf_return: ({ bookTitle, at, stage, waiting, things }) => {
		const noun = the(things);
		const item = quoted(bookTitle);
		const date = new Date(at * 1000).toLocaleDateString("he-IL", {
			day: "numeric",
			month: "long",
			timeZone: "UTC",
		});
		return stage === "soon"
			? {
					subject: `${item} חוזר למדף הספרייה ב־${date}`,
					lead: `${item}, שקיבלתם, יחזור למדף הספרייה ב־${date} וכל השכנים יוכלו לשאול את ${noun}.`,
					tail: waiting
						? `שכנים מחכים ${things ? "לפריט" : "לספר"}. אם צריך עוד זמן, אפשר לדחות את המועד בעמוד שלו.`
						: `אם צריך עוד זמן, אפשר לדחות את המועד בעמוד של ${noun}, או לשמור אותו לעצמכם שם.`,
				}
			: {
					subject: `${item} חזר למדף הספרייה`,
					lead: `${item} חזר למדף הספרייה, ושכנים יכולים לשאול את ${noun} שוב.`,
					tail: "אפשר לשנות זאת בכל עת בעמוד שלו.",
				};
	},

	handoff: ({ bookTitle, otherName, stage, day, period, place, code }) => {
		const book = quoted(bookTitle);
		const when = `${day} ${
			{ morning: "בבוקר", afternoon: "אחר הצהריים", evening: "בערב" }[period]
		}`;
		if (stage === "proposed")
			return {
				subject: `הצעת מועד ל־${book}`,
				lead: `${otherName} מציע/ה למסור את ${book} ב־${when}.`,
				tail: "אשרו בעמוד ההשאלה, או הציעו מועד אחר.",
			};
		const details = [
			place ? `איפה: ${place}` : null,
			code ? `קוד המסירה: ${code} — הראו אותו לשואל/ת בפגישה` : null,
		]
			.filter(Boolean)
			.join("\n");
		return {
			subject: `נקבע: ${book}, ${when}`,
			lead: `${otherName} אישר/ה. ${book} ב־${when}.\n\n${details}`,
			tail: "הפרטים גם בעמוד ההשאלה.",
		};
	},

	waitlist_offer: ({ bookTitle, ownerName, hours, things }) => {
		const book = quoted(bookTitle);
		return {
			subject: `${book} פנוי — שמור לכם`,
			lead: `${things ? "" : "עותק של "}${book} (של ${ownerName}) פנוי עכשיו. הוא שמור לכם ל־${hours} שעות; אחר כך יעבור לבא/ה בתור.`,
			tail: things ? "בקשו אותו מעמוד הפריט." : "בקשו אותו מעמוד הספר.",
		};
	},

	wishlist_available: ({ bookTitle, ownerName, things }) => {
		const book = quoted(bookTitle);
		return {
			subject: `${book} פנוי להשאלה`,
			lead: things
				? `מהרשימה שלכם: ${book} (של ${ownerName}) פנוי עכשיו.`
				: `ספר מהרשימה שלכם: עותק של ${book} (של ${ownerName}) פנוי עכשיו.`,
			tail: things ? "בקשו אותו מעמוד הפריט." : "בקשו אותו מעמוד הספר.",
		};
	},

	report: ({ reportKind, reporterName, subjectName, bookTitle, body }) => {
		const kind =
			{
				damage: "נזק",
				loss: "אובדן",
				no_show: "אי-הגעה",
				conduct: "התנהגות",
				other: "אחר",
			}[reportKind] ?? reportKind;
		if (!subjectName && reportKind === "other") {
			const said = [
				bookTitle ? `על: ${quoted(bookTitle)}` : null,
				body ? `“${body}”` : null,
			]
				.filter(Boolean)
				.join("\n");
			return {
				subject: `${reporterName} כתב/ה למודרטורים`,
				lead: `${reporterName} כתב/ה למודרטורים.\n\n${said}`,
				tail: "זה דורש אדם, לא מערכת. אפשר לקרוא ולענות בעמוד הניהול.",
			};
		}
		const about = [
			bookTitle ? `ספר: ${quoted(bookTitle)}` : null,
			subjectName ? `לגבי: ${subjectName}` : null,
			body ? `“${body}”` : null,
		]
			.filter(Boolean)
			.join("\n");
		return {
			subject: `דיווח חדש (${kind}) מ־${reporterName}`,
			lead: `${reporterName} דיווח/ה על ${kind}.\n\n${about}`,
			tail: "זה דורש אדם, לא מערכת. הרשימה בעמוד הניהול.",
		};
	},

	report_update: ({ bookTitle, event, toModerators, body }) => {
		const about = bookTitle ? ` (${quoted(bookTitle)})` : "";
		const lead =
			event === "reply"
				? toModerators
					? `תשובה חדשה בדיווח${about}`
					: `המודרטורים כתבו לכם על הדיווח${about}`
				: event === "resolved"
					? `הדיווח שלכם טופל${about}`
					: `הדיווח שלכם נסגר${about}`;
		return {
			subject: lead,
			lead: body ? `${lead}\n\n“${body}”` : lead,
			tail: "התשובות גלויות רק לכם ולמודרטורים.",
		};
	},

	copy_damage: ({ bookTitle, reporterName, fromName, body }) => {
		const from = fromName ? ` (הגיע מ${fromName})` : "";
		const lead = `${reporterName} מדווח/ת שהספר ${quoted(bookTitle)} הגיע פגום${from}.`;
		return {
			subject: lead,
			lead,
			tail: [
				body ? `“${body}”` : null,
				"המודרטורים קיבלו את אותו הדיווח. ההחלטה מה לעשות היא שלכם.",
			]
				.filter(Boolean)
				.join("\n\n"),
		};
	},

	contact: ({ topic, who }) => ({
		subject: `${
			{ feedback: "משוב", data: "בקשת מידע", complaint: "תלונה" }[topic] ??
			topic
		} מ־${who}`,
		tail: "השיבו ישירות לכתובת הזו. בקשת מידע לפי חוק הגנת המידע — חודש לענות.",
	}),

	ask: ({ stage, what: asked, otherName: name, offered: theirs, by }) => {
		const what = quoted(asked);
		const offered = theirs ? quoted(theirs) : what;
		switch (stage) {
			case "new": {
				const when = { today: "היום", week: "השבוע", whenever: "בלי לחץ" }[
					by ?? "whenever"
				];
				return {
					subject: `${name} מחפש/ת ${what} (${when})`,
					lead: `${name} שאל/ה את השכנים: ${what}. מתי: ${when}. יש לכם? אפשר להציע את שלכם.`,
					tail: "ההצעה לא מוסיפה דבר למדף שלכם.",
				};
			}
			case "offer":
				return {
					subject: `ל${name} יש ${offered} בשבילכם`,
					lead: `ביקשתם ${what}, ו${name} מציע/ה את ${offered}. קחו את ההצעה ותראו לאן לבוא.`,
					tail: "אם כמה שכנים הציעו, בוחרים אחת.",
				};
			case "taken":
				return {
					subject: `${name} לקח/ה את ההצעה שלכם`,
					lead: `${name} רוצה לשאול את ${offered}. בעמוד ההשאלה: מתי באים, והקוד למסירה.`,
					tail: "הפריט לא מופיע במדפים אלא אם תבחרו.",
				};
			case "sorted":
				return {
					subject: `${what}: הסתדר, תודה`,
					lead: `${name} כבר לא צריך/ה ${what}. תודה שהצעתם.`,
					tail: "רוצים להשאיר את שלכם על המדף לפעם הבאה? בוחרים בעמוד ההשאלות.",
				};
		}
	},
};
