/**
 * The yarn colours offered when adding a yarn or changing its colour (names in
 * `STRINGS.yarnColors`). Any other colour can be chosen with "More colours".
 * @module ui/yarn-colors
 */
import { openPopup } from './popup.js';
import { STRINGS } from './strings.js';

/** @type {ReadonlyArray<{key: string, color: string}>} */
export const YARN_COLORS = Object.freeze([
  { key: 'white', color: '#fbfaf5' },
  { key: 'cream', color: '#f3ead3' },
  { key: 'babyPink', color: '#f4b6c2' },
  { key: 'rose', color: '#e07a8f' },
  { key: 'red', color: '#c8323c' },
  { key: 'coral', color: '#f08a6c' },
  { key: 'orange', color: '#ee8a2c' },
  { key: 'mustard', color: '#d9a62e' },
  { key: 'lemon', color: '#f5e27a' },
  { key: 'mint', color: '#a8dcc0' },
  { key: 'sage', color: '#9bb08a' },
  { key: 'green', color: '#4f9a52' },
  { key: 'forest', color: '#2f5d3a' },
  { key: 'sky', color: '#9cc9ec' },
  { key: 'blue', color: '#3f74c4' },
  { key: 'navy', color: '#24365e' },
  { key: 'lilac', color: '#c4aee0' },
  { key: 'purple', color: '#7a4fa3' },
  { key: 'tan', color: '#d4b48c' },
  { key: 'caramel', color: '#b07a45' },
  { key: 'brown', color: '#6e4a32' },
  { key: 'lightGrey', color: '#c9c9c9' },
  { key: 'grey', color: '#7d7d7d' },
  { key: 'black', color: '#2a2a2a' },
]);

const MORE = 'more';
/** @type {HTMLInputElement|null} hidden colour field behind "More colours…" */
let picker = null;

/**
 * Let the user choose a yarn colour from a grid under `anchor`, or any colour with "More
 * colours…". `onColor` gets the colour and its name ('' for a colour from "More colours…").
 * @param {HTMLElement} anchor
 * @param {(color: string, name: string) => void} onColor
 */
export function chooseYarnColor(anchor, onColor) {
  const items = [
    ...YARN_COLORS.map(({ key, color }) => ({
      id: key,
      label: STRINGS.yarnColors[key],
      dot: color,
    })),
    { id: MORE, label: STRINGS.yarns.moreColors, icon: '➕' },
  ];
  openPopup(
    anchor,
    items,
    (id) => {
      if (id !== MORE) {
        onColor(YARN_COLORS.find((c) => c.key === id).color, STRINGS.yarnColors[id]);
        return;
      }
      if (!picker) {
        picker = Object.assign(document.createElement('input'), { type: 'color', tabIndex: -1 });
        picker.className = 'sr';
        picker.setAttribute('aria-hidden', 'true');
        document.body.append(picker);
      }
      picker.onchange = () => onColor(picker.value, '');
      picker.click();
    },
    { grid: true },
  );
}
