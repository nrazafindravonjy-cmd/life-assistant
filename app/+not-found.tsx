import { Link } from 'expo-router';
import { View } from 'react-native';
import { T } from '../ui/Text';

export default function NotFound() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <T v="title">Page not found</T>
      <Link href="/"><T v="semibold">Back to Today</T></Link>
    </View>
  );
}
