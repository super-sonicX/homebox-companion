import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures/test';
import { json } from './fixtures/api';
import { detectedItems } from './fixtures/data';
import { selectLocation, analyzePhotos } from './helpers/scan';

test.use({
	userAgent:
		'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36',
	viewport: { width: 390, height: 844 },
	isMobile: true,
	hasTouch: true,
});

for (const order of [
	['Camera', 'Upload'],
	['Upload', 'Camera'],
]) {
	test('Android LAN review preserves photos with ' + order[0] + ' first', async ({ page, api }) => {
		await page.addInitScript(() => {
			Object.defineProperty(Crypto.prototype, 'randomUUID', { value: undefined });
		});
		const requests: string[] = [];
		api.on('POST', '/api/tools/vision/detect', (request) => {
			requests.push(request.postDataBuffer()!.toString('latin1'));
			return json(detectedItems(['Cordless drill']));
		});
		await selectLocation(page);
		for (const [index, source] of order.entries()) {
			if (index) await page.getByRole('button', { name: 'Expand options' }).click();
			const pending = page.waitForEvent('filechooser');
			await page.getByRole('button', { name: source, exact: true }).click();
			const chooser = await pending;
			expect(await chooser.element().getAttribute('capture')).toBe(
				source === 'Camera' ? 'environment' : null
			);
			await chooser.setFiles({
				name: source + '.jpg',
				mimeType: 'image/jpeg',
				buffer: readFileSync(
					new URL(
						'../../../tests/assets/single_item_multi_image_' + (index + 1) + '.jpg',
						import.meta.url
					)
				),
			});
			await expect(page.getByText(index ? '2 photos' : '1 photo', { exact: true })).toBeVisible();
		}
		await analyzePhotos(page);
		expect(requests).toHaveLength(1);
		expect(requests[0].match(/filename="(Upload|Camera)\.jpg"/g)).toEqual(
			order.map((source) => 'filename="' + source + '.jpg"')
		);
		await expect(page.getByRole('tab', { name: 'Your Photos (2)' })).toBeVisible();
		await expect(page.getByRole('tab', { name: 'Library Images' })).toBeEnabled();
	});
}
