// The music of the site: a chiptune loop that the browser makes from square, triangle, sine and noise voices, so there is no audio file.
// It is off until the sound button in the bar is pressed, and it pauses while the tab is hidden. Each kick sends a `beat` event, which the background answers with a ring of light.

const button = document.querySelector('[data-sound-toggle]');

// A step is a sixteenth note, and a bar has 16.
const stepLength = 60 / 112 / 4;

// A minor, F, C and G, a bar each, as MIDI notes.
const chords = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
const bassSteps = new Set([0, 3, 6, 8, 11, 14]);

// The melody of each bar, as step: note. It plays on every second pass through the chords.
const lead = [
	{0: 76, 6: 81, 8: 79, 12: 76},
	{0: 77, 6: 81, 8: 79, 12: 72},
	{0: 76, 6: 79, 8: 84, 12: 79},
	{0: 74, 6: 79, 8: 83, 12: 74},
];

let audio;
let master;
let noise;
let timer = 0;
let step = 0;
let nextTime = 0;

function setUp() {
	audio = new AudioContext();
	master = audio.createGain();
	master.gain.value = 0.12;
	master.connect(audio.destination);

	noise = audio.createBuffer(1, audio.sampleRate * 0.05, audio.sampleRate);
	const samples = noise.getChannelData(0);

	for (let index = 0; index < samples.length; index++) {
		samples[index] = Math.random() * 2 - 1;
	}
}

// Every voice starts at full volume and fades out.
function envelope(time, duration, volume) {
	const gain = audio.createGain();
	gain.gain.setValueAtTime(volume, time);
	gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
	gain.connect(master);
	return gain;
}

function tone(type, note, time, duration, volume) {
	const oscillator = audio.createOscillator();
	oscillator.type = type;
	oscillator.frequency.setValueAtTime(440 * 2 ** ((note - 69) / 12), time);
	oscillator.connect(envelope(time, duration, volume));
	oscillator.start(time);
	oscillator.stop(time + duration);
	return oscillator;
}

// A sine that drops in pitch.
function kick(time) {
	const {frequency} = tone('sine', 50, time, 0.15, 1);
	frequency.setValueAtTime(150, time);
	frequency.exponentialRampToValueAtTime(40, time + 0.12);
}

function hat(time) {
	const source = audio.createBufferSource();
	const filter = audio.createBiquadFilter();
	source.buffer = noise;
	filter.type = 'highpass';
	filter.frequency.value = 7000;
	source.connect(filter).connect(envelope(time, 0.05, 0.25));
	source.start(time);
}

function play(index, time) {
	const bar = Math.floor(index / 16) % 8;
	const beat = index % 16;
	const chord = chords[bar % 4];

	// The arpeggio climbs the chord, then the same notes an octave up.
	tone('square', chord[beat % 3] + 12 * (Math.floor(beat / 3) % 2), time, stepLength * 0.9, 0.12);

	if (bassSteps.has(beat)) {
		tone('triangle', chord[0] - 12, time, stepLength * 2, 0.7);
	}

	const note = bar >= 4 && lead[bar % 4][beat];

	if (note) {
		tone('square', note, time, stepLength * 3, 0.2);
	}

	if (beat % 4 === 0) {
		kick(time);
		setTimeout(() => dispatchEvent(new Event('beat')), (time - audio.currentTime) * 1000);
	}

	if (beat % 4 === 2) {
		hat(time);
	}
}

// Notes are booked a little ahead on the audio clock, which keeps time better than a timer does.
function schedule() {
	while (nextTime < audio.currentTime + 0.1) {
		play(step++, nextTime);
		nextTime += stepLength;
	}
}

function start() {
	if (!audio) {
		setUp();
	}

	audio.resume();

	// Not before the notes that were booked when it last stopped.
	nextTime = Math.max(nextTime, audio.currentTime + 0.05);
	clearInterval(timer);
	timer = setInterval(schedule, 25);
}

function stop() {
	clearInterval(timer);
	audio?.suspend();
}

function isOn() {
	return button.getAttribute('aria-pressed') === 'true';
}

if (button) {
	button.addEventListener('click', () => {
		const on = !isOn();
		button.setAttribute('aria-pressed', String(on));

		if (on) {
			start();
		} else {
			stop();
		}
	});

	// A phone keeps the sound off until a finger lifts, and after a call.
	addEventListener('pointerup', () => {
		if (isOn() && audio && audio.state !== 'running') {
			audio.resume();
		}
	});

	// The timers of a hidden tab are slowed down, which would make the music stutter.
	document.addEventListener('visibilitychange', () => {
		if (!isOn()) {
			return;
		}

		if (document.hidden) {
			stop();
		} else {
			start();
		}
	});
}
