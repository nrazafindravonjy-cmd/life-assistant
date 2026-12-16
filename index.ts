import 'expo-router/entry';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './widgets/handler';

if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);
