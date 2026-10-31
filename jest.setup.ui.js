/* global jest */
// Icon fonts are native assets that the Jest environment cannot load; render a plain
// placeholder with the icon name instead (accessibility labels live on the buttons).
jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = require('react-native');
  const Icon = ({ name }) => require('react').createElement(Text, null, `[${name}]`);
  Icon.glyphMap = {};
  return { __esModule: true, default: Icon };
});
