import { useLocalSearchParams } from 'expo-router';
import { ComingSoon } from '../../ui/ComingSoon';

export default function ModuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ComingSoon id={id} back />;
}
