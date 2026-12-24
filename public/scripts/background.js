// The background of every page: a grid of dots with a slow plasma drifting through it, like an old demo effect.
// The dots also light up and part around the pointer, and each `beat` event from `sound.js` sends a ripple out from the sound button, which moves the dots it passes and adds no light of its own.
// It draws 30 times a second, or at the screen's rate while the pointer's glow moves. With reduced motion, the grid stays still and plain.

const canvas = document.querySelector('[data-background]');
const context = canvas?.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const darkMode = matchMedia('(prefers-color-scheme: dark)');

const spacing = 28;
const radius = 180;
const push = 7;
const frameInterval = 1000 / 30;

// A ripple crosses the whole screen in its life, in seconds, and fades as it goes.
// It reaches `ringWidth` to each side of its crest, moves a dot by up to `ringPush`, and grows a dot on the crest by `ringLift`.
const ringLife = 1.2;
const ringWidth = 90;
const ringPush = 11;
const ringLift = 1;

const pointer = {x: 0, y: 0, active: false};
const glow = {x: 0, y: 0, strength: 0};
const lit = [];
let width = 0;
let height = 0;
let frame = 0;
let lastDraw = 0;
const rings = [];

// The theme button in the bar sets the scheme on the root. Otherwise, the system's applies.
function isDark() {
	const chosen = document.documentElement.style.colorScheme;
	return chosen ? chosen === 'dark' : darkMode.matches;
}

function colors() {
	return isDark()
		? {dot: 'rgba(255, 255, 255, 0.11)', accent: 'rgb(74, 222, 128)'}
		: {dot: 'rgba(0, 0, 0, 0.13)', accent: 'rgb(22, 163, 74)'};
}

function resize() {
	const ratio = Math.min(devicePixelRatio, 2);
	width = innerWidth;
	height = innerHeight;
	canvas.width = width * ratio;
	canvas.height = height * ratio;
	context.setTransform(ratio, 0, 0, ratio, 0, 0);
	draw();
}

// Four sine waves, summed: two straight, one diagonal, and one in rings from the middle. Only the crests light up, so most of the grid stays quiet.
function plasma(x, y, time) {
	const value = Math.sin(x * 0.012 + time * 0.7)
		+ Math.sin(y * 0.015 - time * 0.5)
		+ Math.sin((x + y) * 0.008 + time * 0.3)
		+ Math.sin(Math.hypot(x - width / 2, y - height / 2) * 0.014 - time * 0.9);
	return Math.min(1, Math.max(0, value / 2)) ** 2;
}

// Without a time, the grid is plain.
function draw(time) {
	const {dot, accent} = colors();
	const wave = time === undefined ? 0 : 0.6;
	const reach = Math.hypot(width, height);

	while (rings.length > 0 && time - rings[0].start > ringLife) {
		rings.shift();
	}
	context.clearRect(0, 0, width, height);
	context.fillStyle = dot;
	lit.length = 0;

	// The grid is centered, so the margins are even at every width.
	const startX = (width % spacing) / 2;
	const startY = (height % spacing) / 2;

	for (let x = startX; x <= width; x += spacing) {
		for (let y = startY; y <= height; y += spacing) {
			const dx = x - glow.x;
			const dy = y - glow.y;
			const distance = Math.hypot(dx, dy);
			const near = glow.strength * Math.max(0, 1 - distance / radius) ** 2;
			const amount = Math.max(near, wave && wave * plasma(x, y, time));
			const offset = distance > 0 ? (push * near) / distance : 0;
			let dotX = x + dx * offset;
			let dotY = y + dy * offset;
			let lift = 0;

			// The dots ahead of the crest are pulled back to it and the dots behind are pushed on, so the grid bunches up at the crest, like a wave through water.
			for (const ring of rings) {
				const age = (time - ring.start) / ringLife;
				const ringX = x - ring.x;
				const ringY = y - ring.y;
				const far = Math.hypot(ringX, ringY);
				const gap = (far - age * reach) / ringWidth;

				if (Math.abs(gap) < 1 && far > 0) {
					const move = (-Math.sin(Math.PI * gap) * ringPush * (1 - age)) / far;
					dotX += ringX * move;
					dotY += ringY * move;
					lift += (1 - Math.abs(gap)) * ringLift * (1 - age);
				}
			}

			if (amount < 0.01) {
				const size = 1.5 + lift;
				context.fillRect(dotX - size / 2, dotY - size / 2, size, size);
				continue;
			}

			lit.push(dotX, dotY, amount, lift);
		}
	}

	// The lit dots are drawn together, so the color is set once, not for each dot.
	context.fillStyle = accent;

	for (let index = 0; index < lit.length; index += 4) {
		const amount = lit[index + 2];
		const size = 1.5 + amount * 1.5 + lit[index + 3];
		context.globalAlpha = 0.15 + amount * 0.85;
		context.fillRect(lit[index] - size / 2, lit[index + 1] - size / 2, size, size);
	}

	context.globalAlpha = 1;
}

function step(now) {
	frame = requestAnimationFrame(step);

	const settled = Math.abs(pointer.x - glow.x) < 0.5
		&& Math.abs(pointer.y - glow.y) < 0.5
		&& Math.abs((pointer.active ? 1 : 0) - glow.strength) < 0.01;

	if (settled && now - lastDraw < frameInterval) {
		return;
	}

	lastDraw = now;

	// The glow eases toward the pointer, and fades in and out instead of jumping.
	glow.x += (pointer.x - glow.x) * 0.18;
	glow.y += (pointer.y - glow.y) * 0.18;
	glow.strength += ((pointer.active ? 1 : 0) - glow.strength) * 0.12;
	draw(now / 1000);
}

// The browser stops the frames of a hidden tab by itself.
function run() {
	cancelAnimationFrame(frame);
	frame = 0;
	rings.length = 0;

	if (reducedMotion.matches) {
		draw();
	} else {
		frame = requestAnimationFrame(step);
	}
}

if (context) {
	addEventListener('resize', resize);
	reducedMotion.addEventListener('change', run);

	// Without motion, nothing else redraws the grid in the new colors.
	darkMode.addEventListener('change', () => frame || draw());
	addEventListener('themechange', () => frame || draw());

	const soundButton = document.querySelector('[data-sound-toggle]');

	// Only while the frames run, so a still grid keeps no rings.
	addEventListener('beat', () => {
		const box = soundButton?.getBoundingClientRect();

		if (frame && box) {
			rings.push({x: box.x + box.width / 2, y: box.y + box.height / 2, start: performance.now() / 1000});
		}
	});

	addEventListener('pointermove', event => {
		if (event.pointerType !== 'mouse') {
			return;
		}

		if (!pointer.active) {
			// Start the glow where the pointer enters, not where it left.
			glow.x = event.clientX;
			glow.y = event.clientY;
		}

		pointer.x = event.clientX;
		pointer.y = event.clientY;
		pointer.active = true;
	}, {passive: true});

	document.documentElement.addEventListener('pointerleave', () => {
		pointer.active = false;
	});

	// The game covers the page, so the grid rests while it runs.
	addEventListener('game', ({detail: isPlaying}) => {
		if (isPlaying) {
			cancelAnimationFrame(frame);
			frame = 0;
		} else {
			run();
		}
	});

	resize();
	run();
}
