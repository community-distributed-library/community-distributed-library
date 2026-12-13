import { Composition } from "remotion";
import { Explainer, length } from "./Explainer.tsx";
import * as neighbours from "./neighbours/Neighbours.tsx";
import { FPS, frames } from "./theme.ts";

/**
 * The explainer, in the two shapes it is shown in, and the film for a
 * street's group chat, portrait only.
 */
export function Root() {
	return (
		<>
			{(["landscape", "portrait"] as const).map((shape) => (
				<Composition
					key={shape}
					id={`explainer-${shape}`}
					component={Explainer}
					defaultProps={{ shape }}
					width={frames[shape].width}
					height={frames[shape].height}
					fps={FPS}
					durationInFrames={length}
				/>
			))}
			<Composition
				id="neighbours"
				component={neighbours.Neighbours}
				width={neighbours.WIDTH}
				height={neighbours.HEIGHT}
				fps={FPS}
				durationInFrames={neighbours.length}
			/>
		</>
	);
}
