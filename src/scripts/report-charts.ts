import Chart from 'chart.js/auto';
import type { ChartConfiguration } from 'chart.js';

declare global {
	interface Window {
		RmgReportCharts?: {
			render: (canvasId: string, config: ChartConfiguration) => void;
			gradient: (canvasId: string, topColor: string, bottomColor: string) => CanvasGradient;
			destroy: (canvasId: string) => void;
		};
	}
}

const instances = new Map<string, Chart>();

window.RmgReportCharts = {
	render(canvasId, config) {
		const canvas = document.getElementById(canvasId);
		if (!(canvas instanceof HTMLCanvasElement)) {
			throw new Error(`Report chart canvas not found: ${canvasId}`);
		}
		instances.get(canvasId)?.destroy();
		instances.set(canvasId, new Chart(canvas, config));
	},
	gradient(canvasId, topColor, bottomColor) {
		const canvas = document.getElementById(canvasId);
		if (!(canvas instanceof HTMLCanvasElement)) {
			throw new Error(`Report chart canvas not found: ${canvasId}`);
		}
		const context = canvas.getContext('2d');
		if (!context) throw new Error(`Could not create a chart context: ${canvasId}`);
		const fill = context.createLinearGradient(0, 0, 0, canvas.clientHeight || 280);
		fill.addColorStop(0, topColor);
		fill.addColorStop(1, bottomColor);
		return fill;
	},
	destroy(canvasId) {
		instances.get(canvasId)?.destroy();
		instances.delete(canvasId);
	},
};

window.dispatchEvent(new Event('rmg-report-charts-ready'));
