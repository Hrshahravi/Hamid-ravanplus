import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AudioMouthDriver,
  SpeechActivityTracker,
  brightnessOf,
  poseToViseme,
  rmsOf,
  type MouthPose,
} from './audioLipSync.ts';

function sine(frequency: number, amplitude: number, sampleRate = 16000, length = 1024): Float32Array {
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }
  return samples;
}

test('loudness and brightness read a waveform predictably', () => {
  assert.equal(rmsOf(new Float32Array(0)), 0);
  assert.equal(rmsOf(new Float32Array(128)), 0);
  const voice = sine(220, 0.4);
  assert.ok(rmsOf(voice) > 0.25 && rmsOf(voice) < 0.35);
  const low = brightnessOf(sine(120, 0.4));
  const high = brightnessOf(sine(3200, 0.4));
  assert.ok(low >= 0 && low < 0.3, `low ${low}`);
  assert.ok(high > low, `high ${high} low ${low}`);
  assert.equal(brightnessOf(new Float32Array(64)), 0);
});

test('the mouth opens only while there is speech and closes through silence', () => {
  const driver = new AudioMouthDriver({ hangoverSeconds: 0.15, smoothingSeconds: 0.02 });
  const silent = new Float32Array(1024);
  // A few quiet frames establish the noise floor; the mouth stays shut.
  let pose = driver.process(silent, 0.05);
  pose = driver.process(sine(220, 0.01), 0.05);
  assert.equal(pose.speaking, false);
  assert.ok(pose.jaw < 0.02);

  // A spoken frame opens the jaw and chooses a shape, never all shapes at once.
  for (let frame = 0; frame < 12; frame += 1) {
    pose = driver.process(sine(260, 0.45), 0.03);
  }
  assert.equal(pose.speaking, true);
  assert.ok(pose.jaw > 0.35, `jaw ${pose.jaw}`);
  assert.ok(pose.aa + pose.E + pose.I + pose.O + pose.U > 0.05);
  const active = [pose.aa, pose.E, pose.I, pose.O, pose.U].filter((value) => value > 0.05);
  assert.ok(active.length <= 3, 'not every viseme should fire together');

  // Silence closes the mouth after the short hangover, with no motion left.
  for (let frame = 0; frame < 20; frame += 1) {
    pose = driver.process(silent, 0.05);
  }
  assert.equal(pose.speaking, false);
  assert.ok(pose.jaw < 0.02, `jaw after silence ${pose.jaw}`);
  assert.ok(pose.energy < 0.02);

  // Interruption closes it immediately, even mid-speech.
  for (let frame = 0; frame < 8; frame += 1) driver.process(sine(260, 0.45), 0.03);
  const stopped = driver.stop();
  assert.equal(stopped.speaking, false);
  assert.equal(stopped.jaw, 0);
  assert.equal(stopped.aa, 0);
});

test('the high-frequency hint widens the mouth and the low-frequency hint rounds it', () => {
  const high = new AudioMouthDriver({ smoothingSeconds: 0.02 });
  let highPose = high.process(new Float32Array(1024), 0.02);
  for (let frame = 0; frame < 12; frame += 1) highPose = high.process(sine(4200, 0.4), 0.04);
  assert.ok(highPose.I + highPose.E > 0.04, 'bright sound widens');
  assert.equal(highPose.O > 0.08, false);

  const low = new AudioMouthDriver({ smoothingSeconds: 0.02 });
  let lowPose = low.process(new Float32Array(1024), 0.02);
  for (let frame = 0; frame < 12; frame += 1) lowPose = low.process(sine(90, 0.4), 0.04);
  assert.ok(lowPose.O + lowPose.U > 0.04, 'dark sound rounds');
  assert.equal(lowPose.I > 0.08, false);
});

test('speech activity stays open only while events keep arriving and stops at once', () => {
  const tracker = new SpeechActivityTracker(600);
  assert.equal(tracker.isSpeaking(1000), false);
  tracker.onSpeech(1000);
  assert.equal(tracker.isSpeaking(1100), true);
  // A long pause or engine buffering closes the gate without waiting for onend.
  assert.equal(tracker.isSpeaking(1750), false);
  // Resuming events re-opens it immediately.
  tracker.onSpeech(1800);
  assert.equal(tracker.isSpeaking(1850), true);
  tracker.onEnd();
  assert.equal(tracker.isSpeaking(1860), false);
  tracker.onSpeech(2000);
  tracker.stop();
  assert.equal(tracker.isSpeaking(2010), false);
});

test('a real-audio pose maps to the strongest mouth shape and closes on silence', () => {
  const base: MouthPose = {
    jaw: 0,
    aa: 0,
    E: 0,
    I: 0,
    O: 0,
    U: 0,
    energy: 0,
    speaking: false,
  };
  assert.equal(poseToViseme(base), 'rest');
  assert.equal(poseToViseme({ ...base, jaw: 0.4, speaking: true, energy: 0.5, aa: 0.6 }), 'aa');
  assert.equal(poseToViseme({ ...base, jaw: 0.3, speaking: true, energy: 0.4, O: 0.5, aa: 0.1 }), 'O');
  assert.equal(poseToViseme({ ...base, jaw: 0.25, speaking: true, energy: 0.3, I: 0.4 }), 'I');
  // A quiet, closed mouth never moves even if a stale shape value is left.
  assert.equal(poseToViseme({ ...base, aa: 0.5, speaking: false, energy: 0.01 }), 'rest');
});
