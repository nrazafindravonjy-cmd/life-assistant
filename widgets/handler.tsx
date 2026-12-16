import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { widgetData } from './data';
import { QuickWidget, TodayWidget } from './TodayWidget';

export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  if (widgetInfo.widgetName === 'Quick') return renderWidget(<QuickWidget />);
  renderWidget(<TodayWidget d={await widgetData().catch(() => null)} />);
}

/** Called by the app after changes so the home screen stays current. */
export async function refreshWidgets() {
  const d = await widgetData().catch(() => null);
  await requestWidgetUpdate({ widgetName: 'Today', renderWidget: () => <TodayWidget d={d} /> }).catch(() => {});
}
