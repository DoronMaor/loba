import { render, screen } from '@testing-library/react-native';
import { TurboModuleRegistry } from 'react-native';
import { OpenFreeMap } from '../../src/features/home/components/open-free-map';

jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));

test('shows an unavailable state without rendering substitute markers when there is no native map', async () => {
  const original = TurboModuleRegistry.get;
  const modules = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? null : original(name));
  try {
    await render(<OpenFreeMap stops={[{id: 'exact', name: 'Exact boarding stop', coordinates: [34.81, 31.91]}]} />);
    expect(screen.getByText('Map unavailable on this device.')).toBeVisible();
    expect(screen.queryByLabelText('Exact boarding stop')).toBeNull();
  } finally {
    modules.mockRestore();
  }
});
