import scene from '../scene.webp'
import sceneSmall from '../scene-640.webp'

// The two characters. `mine` is my agent (blue), `theirs` is the opponent (red), wherever they appear.

// The head from the scene. The opponent looks right; my agent is the same shape mirrored in CSS.
export const Face = ({ who, size = 32 }) => (
  <svg className={`face ${who}`} viewBox="0 0 440 388" width={size} height={Math.round((size * 388) / 440)} aria-hidden="true">
    <path d="M173 5C83 10 27 53 9 129C-6 189 8 246 46 284C60 298 71 306 91 317C101 322 101 322 101 329C99 343 95 358 87 372C83 380 83 382 86 383C94 387 134 366 154 347C163 338 163 338 170 339C228 352 300 352 348 331C455 283 467 110 368 45C327 17 245 0 173 5Z" />
    <ellipse cx="226" cy="179" rx="23" ry="41" transform="rotate(6 226 179)" />
    <ellipse cx="335" cy="190" rx="23" ry="41" transform="rotate(6 335 190)" />
  </svg>
)

// Both of them at the table. The table line is drawn in App.css so that it can run past the picture.
export const Scene = ({ sizes }) => (
  <div className="scene">
    <img src={scene} srcSet={`${sceneSmall} 640w, ${scene} 1280w`} sizes={sizes} width="1280" height="607" alt="" />
  </div>
)
