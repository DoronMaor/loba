// Compatibility shim for Gorhom Bottom Sheet 5.2.14 and Reanimated 4.7.
// Remove when https://github.com/gorhom/react-native-bottom-sheet/issues/2785 ships a fix.
const dependencyIndex = new Map([
  ['useAnimatedStyle', 1],
  ['useAnimatedProps', 1],
  ['useAnimatedReaction', 2],
  ['useAnimatedScrollHandler', 1],
  ['useDerivedValue', 1],
  ['useHandler', 1],
]);

module.exports = function ({ types }) {
  return {
    name: 'loba-native-bottom-sheet-dependencies',
    visitor: {
      CallExpression(path, state) {
        const filename = state.filename?.replace(/\\/g, '/');
        if (!filename?.includes('/node_modules/@gorhom/bottom-sheet/src/')) return;

        const callee = path.get('callee');
        if (!callee.isIdentifier()) return;
        const binding = path.scope.getBinding(callee.node.name)?.path;
        if (!binding?.isImportSpecifier() || binding.parent.source.value !== 'react-native-reanimated') return;
        const imported = binding.node.imported;
        if (!types.isIdentifier(imported)) return;
        const index = dependencyIndex.get(imported.name);
        if (index === undefined || path.node.arguments.length <= index) return;

        if (path.node.arguments.length === index + 1) path.node.arguments.pop();
        else path.node.arguments[index] = types.unaryExpression('void', types.numericLiteral(0));
      },
    },
  };
};
