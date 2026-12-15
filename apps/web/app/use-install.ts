"use client";

import { useEffect, useState } from "react";

/** The event Chrome fires when it would offer to install the app. */
interface InstallPrompt extends Event {
	prompt(): Promise<void>;
}

type Caught = { __installPrompt?: InstallPrompt };

/**
 * "Add to home screen", but only where it means something: the browser
 * offers the prompt, or it is an iPhone, where the only way is by hand.
 * `install()` asks the browser and says true; on an iPhone it says false,
 * and the caller shows the steps instead.
 */
export function useInstall(): { canInstall: boolean; install(): boolean } {
	const [installer, setInstaller] = useState<InstallPrompt | null>(null);
	const [installed, setInstalled] = useState(true);
	const [isIphone, setIsIphone] = useState(false);

	useEffect(() => {
		const standalone =
			window.matchMedia("(display-mode: standalone)").matches ||
			(navigator as { standalone?: boolean }).standalone === true;
		setInstalled(standalone);
		setIsIphone(/iphone|ipad|ipod/i.test(navigator.userAgent));

		// The inline script in the layout may already have caught it.
		const caught = (window as Caught).__installPrompt;
		if (caught) setInstaller(caught);

		const offered = (event: Event) => {
			event.preventDefault();
			setInstaller(event as InstallPrompt);
		};
		const done = () => {
			setInstalled(true);
			setInstaller(null);
			delete (window as Caught).__installPrompt;
		};
		window.addEventListener("beforeinstallprompt", offered);
		window.addEventListener("appinstalled", done);
		return () => {
			window.removeEventListener("beforeinstallprompt", offered);
			window.removeEventListener("appinstalled", done);
		};
	}, []);

	return {
		canInstall: !installed && (installer !== null || isIphone),
		install() {
			if (!installer) return false;
			void installer.prompt();
			// Taking the offer spends it.
			setInstaller(null);
			delete (window as Caught).__installPrompt;
			return true;
		},
	};
}
