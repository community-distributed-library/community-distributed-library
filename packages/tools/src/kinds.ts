/**
 * Every tool is one of three kinds. The kind is how an assistant decides to
 * ask the member before calling it: over MCP it becomes the tool's
 * annotations, on the library's pages WebMCP's.
 *
 * - read: looks, changes nothing.
 * - own: changes the member's own things (their shelf, their queue).
 * - others: reaches another member, or what everyone sees.
 */
export type Kind = "read" | "own" | "others";

export const KINDS: Record<string, { kind: Kind; destructive?: boolean }> = {
	my_profile: { kind: "read" },
	// Moves only this connection's own place in the news; the library is as it was.
	whats_new: { kind: "read" },
	search_catalogue: { kind: "read" },
	browse_shelves: { kind: "read" },
	list_tags: { kind: "read" },
	my_tag_proposals: { kind: "read" },
	my_invites: { kind: "read" },
	get_work: { kind: "read" },
	lookup_isbn: { kind: "read" },
	list_my_shelf: { kind: "read" },
	list_my_loans: { kind: "read" },
	my_waitlist: { kind: "read" },
	get_loan_messages: { kind: "read" },
	my_moderator_messages: { kind: "read" },

	set_lend_limit: { kind: "own" },
	set_away: { kind: "own" },
	clear_away: { kind: "own" },
	set_loan_length: { kind: "own" },
	add_copy: { kind: "own" },
	set_cover: { kind: "own" },
	upload_cover: { kind: "own" },
	update_copy: { kind: "own", destructive: true },
	join_waitlist: { kind: "own" },
	leave_waitlist: { kind: "own", destructive: true },
	withdraw_keep: { kind: "own" },
	set_give_away: { kind: "own" },
	extend_pause: { kind: "own" },

	// Tags and a book's details are shared by every copy of it.
	set_item_tags: { kind: "others", destructive: true },
	propose_tag: { kind: "others" },
	invite_neighbour: { kind: "others" },
	request_loan: { kind: "others" },
	respond_to_request: { kind: "others", destructive: true },
	cancel_loan: { kind: "others", destructive: true },
	extend_loan: { kind: "others" },
	report_problem: { kind: "others" },
	ask_moderators: { kind: "others" },
	nudge: { kind: "others" },
	post_loan_message: { kind: "others" },
	ask_to_keep: { kind: "others" },
	answer_keep: { kind: "others", destructive: true },
	report_missed_handoff: { kind: "others" },

	// The admin's view of how the library is doing: reads, and checks run
	// again, which change nothing anybody sees.
	library_health: { kind: "read" },
	job_runs: { kind: "read" },
	delivery_trace: { kind: "read" },
	library_numbers: { kind: "read" },
	run_checks: { kind: "read" },
	// Moderators' tools: they change what the whole library sees.
	edit_item: { kind: "others", destructive: true },
	set_item_cover: { kind: "others", destructive: true },
	upload_item_cover: { kind: "others", destructive: true },
	remove_item_cover: { kind: "others", destructive: true },
	add_tag: { kind: "others" },
	edit_tag: { kind: "others", destructive: true },
	remove_tag: { kind: "others", destructive: true },
	rename_tag_group: { kind: "others", destructive: true },
};

const CONFIRM =
	"Changes something: say what you will do and get the member's yes first.";
const REACHES =
	"Reaches another member or everyone: say exactly what will be sent or changed and get the member's yes first.";

/** A tool's kind, and the warning its description ends with, if any. */
export function kindOf(name: string): {
	kind: Kind;
	destructive: boolean;
	note: string | null;
} {
	const entry = KINDS[name];
	// A new tool has to be classified before it can be offered.
	if (!entry) throw new Error(`Tool "${name}" has no safety kind`);
	const { kind, destructive = false } = entry;
	return {
		kind,
		destructive,
		note: kind === "read" ? null : kind === "own" ? CONFIRM : REACHES,
	};
}
