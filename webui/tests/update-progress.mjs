import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadPercent, formatETA, formatBytes, activeStep } from '../src/data/updateProgress.ts';

test('percent reflects downloaded bytes only during transfer', () => {
  assert.equal(downloadPercent({status:'checking'}), undefined);
  assert.equal(downloadPercent({status:'downloading', downloadedBytes:12, totalBytes:100}), 12);
  assert.equal(downloadPercent({status:'downloading', downloadedBytes:105, totalBytes:100}), 100);
  assert.equal(downloadPercent({status:'verifying', downloadedBytes:100, totalBytes:100}), undefined);
  assert.equal(downloadPercent({status:'downloading', totalBytes:0}), undefined);
});

test('progress and estimates distinguish unknown and completed stages', () => {
  assert.equal(formatETA(100, 0), undefined);
  assert.equal(formatETA(0, 100), undefined);
  assert.equal(formatETA(300, 100), 'About 3s left');
  assert.equal(formatBytes(1024 * 1024), '1.0 MB');
  assert.equal(activeStep({status:'ready'}), 3);
  assert.equal(activeStep({status:'rechecking'}), 2);
  assert.equal(activeStep({status:'error', phase:'downloading'}), 1);
  assert.equal(activeStep({status:'current'}), -1);
});
