import {Icon,ModeSelector,DeviceCard,Alerts,TrendChart,HistoryTable,HistoryDetail} from './components.js';
import {Room} from './room.js';
import {Assistant} from './assistant.js';
import {OverviewPage,ControlPage,AnalyticsPage,SystemPage} from './pages.js';
export function register(app) {
  for (const [name,component] of Object.entries({'app-icon':Icon,'mode-selector':ModeSelector,'device-card':DeviceCard,'system-alerts':Alerts,'trend-chart':TrendChart,'history-table':HistoryTable,'history-detail':HistoryDetail,'smart-room':Room,'smart-assistant':Assistant,'overview-page':OverviewPage,'control-page':ControlPage,'analytics-page':AnalyticsPage,'system-page':SystemPage})) app.component(name,component);
  return app;
}
