"use client";

import { useState, type ComponentProps } from "react";
import { Bell } from "@phosphor-icons/react/dist/csr/Bell";
import { DeviceMobile } from "@phosphor-icons/react/dist/csr/DeviceMobile";
import { PushToggle } from "./push-toggle.tsx";
import { useInstall } from "./use-install.ts";

interface Labels {
	/** Not shown: what the box is, for whoever cannot see it. */
	title: string;
	notifications: string;
	install: string;
	installIos: string;
	dismiss: string;
}

/**
 * Above the shelves, for a member who is new: two buttons that keep the
 * library within reach, and no more words than that. Notifications, until
 * one of their devices has them and while this one can turn them on; the
 * home screen, where this device can put it there. "Dismiss" closes the box
 * for good, on every device, and is a form: it works without scripts.
 */
export function FirstSteps({
	notifications,
	labels,
	push,
}: {
	/** No device of theirs has notifications yet. */
	notifications: boolean;
	labels: Labels;
	push: ComponentProps<typeof PushToggle>["labels"];
}) {
	const { canInstall, install } = useInstall();
	const [showIosSteps, setShowIosSteps] = useState(false);
	// Until the browser says otherwise, it may be able to.
	const [canNotify, setCanNotify] = useState(true);
	// Nothing this device can do: no box, rather than one with nothing in it.
	if (!(notifications && canNotify) && !canInstall) return null;

	return (
		<section className="first-steps" aria-label={labels.title}>
			{notifications ? (
				<PushToggle
					labels={push}
					quick={{
						label: labels.notifications,
						icon: <Bell size={20} aria-hidden="true" />,
						offered: setCanNotify,
					}}
				/>
			) : null}
			{canInstall ? (
				<button
					type="button"
					className="first-steps-install"
					onClick={() => {
						if (!install()) setShowIosSteps((shown) => !shown);
					}}
				>
					<DeviceMobile size={20} aria-hidden="true" />
					{labels.install}
				</button>
			) : null}
			{showIosSteps ? (
				<p className="muted" role="status">
					{labels.installIos}
				</p>
			) : null}
			<form action="/api/me/first-steps" method="post">
				<button type="submit" className="link">
					{labels.dismiss}
				</button>
			</form>
		</section>
	);
}
