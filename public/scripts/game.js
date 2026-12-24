// Nine Lives: the page falls away, and the cat runs through the career on it. `cat.js` loads this file when a visitor chooses to play.
// The game is `game/src/*.blood`, compiled to WebAssembly: rules, levels and every pixel. This file gives it memory, time and input, shows its picture, and adds the sound and the words.
// Jump with space, arrow up, a click or a tap, and again in the air. Hold for a higher jump. Arrow down or a swipe down dives. Escape leaves.

const tick = 1 / 120; // `TICK` in game.blood
const lowest = 180; // the picture is never lower or narrower than this
const narrowest = 240;
const mostPixels = 480 * 640;
const catX = wide => wide < 300 ? 36 : 60; // `cat_x` in draw.blood
const swipe = 28; // a finger that moves down this far dives
const fallTime = 700;

// The `DID_` bits of game.blood.
const did = {jump: 1, ticket: 2, stomp: 4, hurt: 8, power: 16, life: 32, world: 64, end: 128, bump: 256, spring: 512, boss: 1024, bossHit: 2048, win: 4096, fire: 8192};
const press = 1;
const release = 2;
const dive = 3;

const worlds = [
	['world 1 · 2022', 'TravClan', 'hotels, bookings and hills'],
	['world 2 · 2023', 'LikeMinds', 'chat bubbles all the way down'],
	['world 3 · 2024', 'Deutsche Telekom', 'a short trip under the masts'],
	['world 4 · 2024 to now', 'Zomato', 'dinner rush, mind the bugs'],
	['world ∞', 'still cooking', 'no levels left, only speed'],
];

const atBoss = 5; // the place of the boss, after the worlds
const boss = ['boss · 300+ requests a minute', 'Refresh Loop', 'jump the requests, stomp it when it overheats'];
const bossHits = {2: ['1 of 3', 'debounced', 'it comes back faster'], 1: ['2 of 3', 'cached', 'one more'], 0: ['3 of 3', 'loop stopped', '']};

// The ground and the sky of each world, `soil` and `sky` in draw.blood. Safari on a phone takes the color of its top bar from the page, and of its bottom bar from the game.
const soils = ['#3c2a2c', '#14283a', '#36162c', '#30141e', '#081a0e'];
const skies = ['#1b1c3a', '#0c203d', '#260c2a', '#120e1c', '#000000'];

const powers = {
	1: ['cache hit', 'takes the next crash for you', '/blog/helios-video-caching', 'How the cache works'],
	2: ['−41% app size', 'small cat, small target', '/blog/shrinking-an-ios-app', 'How the app lost 82 MB'],
	3: ['retry', 'one more life'],
};

const style = `
html[data-game], html[data-game] body { background: var(--sky) !important; }
html[data-game] body > :not(.game) { visibility: hidden !important; }
.game { position: fixed; inset: 0; z-index: 30; overflow: hidden; outline: none; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; color: white; }
.game canvas { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; opacity: 0; transition: opacity 450ms; }
.game[data-on] { background: var(--soil); }
.game[data-on] canvas { opacity: 1; }
.game p, .game h2 { margin: 0; color: inherit; text-shadow: 0 2px 0 black; }
.game-score { position: absolute; top: 1.1rem; left: 0; right: 0; text-align: center; font-weight: 700; font-size: 1.35rem; font-variant-numeric: tabular-nums; pointer-events: none; }
.game-score:has(~ .game-end:not([hidden])) { visibility: hidden; }
.game-tools { position: absolute; top: 0.5rem; right: 0.75rem; display: flex; }
.game-tools button { min-width: 44px; min-height: 44px; border: 0; background: none; color: white; font: inherit; cursor: pointer; text-shadow: 0 2px 0 black; }
.game-tools [aria-pressed=false] { opacity: 0.45; }
.game-news { position: absolute; top: 20%; left: 1rem; right: 1rem; text-align: center; pointer-events: none; opacity: 0; transform: translateY(0.5rem); transition: opacity 200ms, transform 200ms; }
.game-news[data-shown] { opacity: 1; transform: none; }
.game-news h2 { font-size: clamp(1.8rem, 6vw, 3.4rem); }
.game-news p:first-child, .game-end b { color: rgb(74, 222, 128); }
.game-end { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 0.9rem; padding: 1.5rem; text-align: center; background: rgb(0 0 0 / 0.72); cursor: default; }
.game-end[hidden] { display: none; }
.game-end h2 { font-size: clamp(2rem, 7vw, 3.6rem); }
.game-end strong { font-size: 2.6rem; line-height: 1; font-variant-numeric: tabular-nums; }
.game-end button { min-height: 48px; padding: 0 1.5rem; border: 0; border-radius: 0.6rem; background: rgb(74, 222, 128); color: black; font: inherit; font-weight: 700; cursor: pointer; }
.game-end button[hidden] { display: none; }
.game-end [data-game-continue]:not([hidden]) + button { background: none; color: white; border: 1px solid white; }
.game-end a { color: rgb(74, 222, 128); text-decoration: underline; min-height: 32px; }
@media (max-height: 480px) {
	.game-news { top: 14%; }
	.game-news h2, .game-end h2 { font-size: 1.7rem; }
	.game-end { gap: 0.4rem; padding: 0.5rem; grid-template-columns: auto auto; column-gap: 0.75rem; }
	.game-end > :not(button) { grid-column: 1 / -1; }
	.game-end strong { font-size: 1.7rem; }
	.game-end [data-game-continue][hidden] + button { grid-column: 1 / -1; }
}
.game button:focus-visible, .game a:focus-visible { outline: 3px solid white; outline-offset: 2px; }`;

/**
Drops what is on the screen, piece by piece. Returns the animations, which play backward to rebuild the page.
*/
function dropPage() {
	const animations = [];

	for (const element of document.querySelectorAll('nav, main :is(h1, h2, h3, p, li, img), footer p')) {
		const box = element.getBoundingClientRect();

		if (box.bottom < 0 || box.top > innerHeight || box.width === 0) {
			continue;
		}

		animations.push(element.animate(
			{transform: ['none', `translateY(${innerHeight - box.top + 80}px) rotate(${(Math.random() - 0.5) * 50}deg)`]},
			{duration: 500 + Math.random() * 250, delay: Math.random() * 200, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'both'},
		));
	}

	return animations;
}

/**
The sound effects, made by the browser, so there are no audio files.
*/
function makeSounds() {
	const audio = new AudioContext();
	const master = audio.createGain();
	master.gain.value = 0.13;
	master.connect(audio.destination);
	let tickets = 0;
	let lastTicket = 0;

	function tone(type, from, to, delay, duration, volume = 0.6) {
		const start = audio.currentTime + delay;
		const oscillator = audio.createOscillator();
		const gain = audio.createGain();
		oscillator.type = type;
		oscillator.frequency.setValueAtTime(from, start);
		oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
		gain.gain.setValueAtTime(volume, start);
		gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
		oscillator.connect(gain).connect(master);
		oscillator.start(start);
		oscillator.stop(start + duration);
	}

	const tune = (notes, length) => notes.forEach((note, index) => tone('square', note, note, index * length, length * 1.6, 0.4));

	return {
		audio,
		play(events, combo) {
			if (events & did.jump) {
				tone('square', 260, 560, 0, 0.13, 0.35);
			}

			if (events & did.spring) {
				tone('triangle', 200, 1100, 0, 0.28, 0.9);
			}

			if (events & did.ticket) {
				// Each ticket of a trail is a note higher.
				tickets = audio.currentTime - lastTicket < 0.5 ? Math.min(tickets + 1, 12) : 0;
				lastTicket = audio.currentTime;
				tone('square', 880 * 2 ** (tickets / 12), 880 * 2 ** (tickets / 12), 0, 0.09, 0.3);
			}

			if (events & did.stomp) {
				tone('square', 180 * 2 ** (Math.min(combo, 8) / 6), 70, 0, 0.14, 0.8);
			}

			if (events & did.bump) {
				tone('triangle', 160, 90, 0, 0.09, 1);
			}

			if (events & did.hurt) {
				tone('sawtooth', 320, 60, 0, 0.32, 0.7);
			}

			if (events & (did.power | did.life)) {
				tune([523, 659, 784, 1047], 0.06);
			}

			if (events & did.fire) {
				tone('sawtooth', 700, 240, 0, 0.09, 0.25);
			}

			if (events & did.boss) {
				tune([196, 185, 196, 185, 147], 0.12);
			}

			if (events & did.bossHit) {
				tone('sawtooth', 500, 50, 0, 0.4, 0.9);
			}

			if (events & did.win) {
				tune([523, 659, 784, 1047, 784, 1047, 1319], 0.11);
			}

			if (events & did.end) {
				tune([392, 330, 262, 196], 0.14);
			}
		},
	};
}

function readBest() {
	try {
		return Number(localStorage.getItem('nine-lives-best')) || 0;
	} catch {
		return 0;
	}
}

function saveBest(score) {
	try {
		localStorage.setItem('nine-lives-best', score);
	} catch {}
}

/**
Plays until the visitor leaves. It throws before it changes the page if the browser cannot run it.
*/
export async function play(cat) {
	const response = await fetch('/game/nine-lives.wasm');

	if (!response.ok) {
		throw new Error(`The game did not load: ${response.status}`);
	}

	const {instance} = await WebAssembly.instantiate(await response.arrayBuffer());
	const blood = instance.exports;
	blood.__wasm_call_ctors?.();
	const game = blood.blood_alloc(blood.nl_size(), 16) >>> 0;
	const pixels = blood.blood_alloc(mostPixels * 4, 16) >>> 0;

	if (!game || !pixels) {
		throw new Error('The game ran out of memory.');
	}

	const read = what => blood.nl_get(game, 1, what);
	const start = (world = 0) => blood.nl_start(game, 1, Math.floor(Math.random() * 2 ** 31), world);

	const isTouch = matchMedia('(pointer: coarse)').matches;
	const root = document.createElement('div');
	root.className = 'game';
	root.tabIndex = -1;
	root.setAttribute('role', 'dialog');
	root.setAttribute('aria-modal', 'true');
	root.setAttribute('aria-label', 'Nine Lives, a running game. Press space or tap to jump, and escape to leave.');
	root.innerHTML = `<style>${style}</style><canvas></canvas>
		<p class="game-score" aria-hidden="true">0</p>
		<div class="game-news" role="status"><p></p><h2></h2><p></p></div>
		<div class="game-end" hidden><p></p><h2></h2><strong></strong><p></p><button type="button" data-game-continue></button><button type="button" data-game-again>run again</button><p></p><p><a href="/#contact" data-game-contact>let's talk →</a></p></div>
		<div class="game-tools"><button type="button" data-game-sound aria-label="Sound" aria-pressed="true">♪</button><button type="button" data-game-leave aria-label="Leave the game">${isTouch ? '✕' : 'esc ✕'}</button></div>`;

	const canvas = root.querySelector('canvas');
	const context = canvas.getContext('2d', {alpha: false});
	const scoreText = root.querySelector('.game-score');
	const news = root.querySelector('.game-news');
	const end = root.querySelector('.game-end');
	const again = end.querySelector('[data-game-again]');
	const resume = end.querySelector('[data-game-continue]');
	const soundToggle = root.querySelector('[data-game-sound]');
	const siteSound = document.querySelector('[data-sound-toggle]');
	const siteSoundWasOn = siteSound?.getAttribute('aria-pressed') === 'true';
	const sounds = makeSounds();
	let isLoud = true;

	function setMusic(on) {
		if (siteSound && (siteSound.getAttribute('aria-pressed') === 'true') !== on) {
			siteSound.click();
		}
	}

	let picture;
	let width;
	let height;
	let scale;

	function resize() {
		scale = Math.min(root.clientWidth / narrowest, root.clientHeight / lowest);
		width = Math.round(root.clientWidth / scale);
		height = Math.round(root.clientHeight / scale);

		// A very long window sees less far, so the picture fits in its memory.
		if (width * height > mostPixels || width > 460) {
			width = Math.min(width, 460);
			height = Math.min(height, 640);
		}

		canvas.width = width;
		canvas.height = height;
		picture = new ImageData(new Uint8ClampedArray(blood.memory.buffer, pixels, width * height * 4), width, height);
	}

	setMusic(true);

	// The page's cat runs to its place in the game, and the cat of the game takes over there.
	const from = cat.getBoundingClientRect();
	const runner = cat.cloneNode(true);
	delete runner.dataset.cat;
	delete runner.dataset.meow;
	runner.dataset.facing = 'right';
	runner.dataset.state = 'jump';
	runner.tabIndex = -1;
	runner.setAttribute('aria-hidden', 'true');
	runner.style.pointerEvents = 'none';

	const others = [...document.body.children].filter(element => !element.inert);
	const {overflow} = document.documentElement.style;
	const dropped = dropPage();
	cat.style.visibility = 'hidden';
	document.documentElement.style.overflow = 'hidden';
	root.append(runner);
	document.body.append(root);

	for (const element of others) {
		element.inert = true;
	}

	start();
	resize();
	root.focus({preventScroll: true});
	dispatchEvent(new CustomEvent('game', {detail: true}));

	const place = (x, bottom, size) => `translate(${x}px, ${bottom - innerHeight}px) scale(${size})`;
	const floor = (144 + Math.trunc((height - lowest) * 3 / 5)) * innerHeight / height;
	runner.animate(
		{transform: [place(from.x + (from.width - 72) / 2, from.bottom, from.width / 72), place(catX(width) * innerWidth / width - 20, floor, 17 * innerWidth / width / 64)]},
		{duration: fallTime, easing: 'ease-in-out', fill: 'both'},
	);

	const listeners = new AbortController();
	const {signal} = listeners;
	const started = performance.now();
	const found = new Set();
	let last = started;
	let owed = 0;
	let frame;
	let isLeaving = false;
	let isOver = false;
	let hasWon = false; // the win screen is up, and the run waits behind it
	let overAt = 0;
	let newsTimer;
	let best = readBest();

	function show(over, title, under, duration = 2200) {
		const [first, second, third] = news.children;
		first.textContent = over;
		second.textContent = title;
		third.textContent = under;
		news.dataset.shown = '';
		clearTimeout(newsTimer);
		newsTimer = setTimeout(() => delete news.dataset.shown, duration);
	}

	function showEnd() {
		const score = read(0);
		const isBest = score > best;
		const [over, title, points, under, , , links, contact] = end.children;
		const place = read(7);

		if (isBest) {
			best = score;
			saveBest(best);
		}

		over.textContent = hasWon ? 'all nine lives are back' : `${read(4)} m · ${read(2)} orders delivered`;
		title.textContent = hasWon ? 'Loop stopped' : (place === atBoss ? 'Beaten by a refresh loop' : (place === 4 ? 'You reached the present' : `Out of lives at ${worlds[place][1]}`));
		points.textContent = score.toLocaleString('en');
		under.innerHTML = isBest ? '<b>a new best</b>' : `best ${best.toLocaleString('en')}`;
		links.innerHTML = [...found].filter(power => powers[power][2]).map(power => `<a href="${powers[power][2]}">${powers[power][3]}</a>`).join(' · ');
		delete news.dataset.shown;
		end.hidden = false;

		// A run that got past the first world can go on from the world it ended in, or from the boss.
		resume.hidden = place === 0;
		resume.textContent = hasWon ? 'keep running' : (place === atBoss ? 'fight it again' : `continue at ${worlds[place][1]}`);
		again.textContent = place === 0 ? 'run again' : 'run from the start';
		contact.hidden = !hasWon;
		(place === 0 ? again : resume).focus({preventScroll: true});
	}

	/** Closes the end screen. After a win the same run goes on, else a new one starts from where this one ended. */
	function goOn() {
		if (!hasWon) {
			restart(read(7));
			return;
		}

		// The last jumps of the fight must not close the win screen.
		if (performance.now() - overAt < 1000) {
			return;
		}

		hasWon = false;
		end.hidden = true;
		root.focus({preventScroll: true});
	}

	function restart(place) {
		end.hidden = true;
		isOver = false;
		hasWon = false;
		found.clear();
		start(place);
		root.focus({preventScroll: true});

		// The boss brings its own banner.
		if (place !== atBoss) {
			show(...worlds[place]);
		}
	}

	return new Promise((resolve, reject) => {
		function finish(error) {
			cancelAnimationFrame(frame);
			clearTimeout(newsTimer);
			listeners.abort();
			root.remove();
			delete document.documentElement.dataset.game;
			document.documentElement.style.removeProperty('--sky');
			sounds.audio.close();
			setMusic(siteSoundWasOn);
			document.documentElement.style.overflow = overflow;
			cat.style.visibility = '';

			for (const element of others) {
				element.inert = false;
			}

			for (const animation of dropped) {
				animation.cancel();
			}

			dispatchEvent(new CustomEvent('game', {detail: false}));
			cat.focus({preventScroll: true});
			error ? reject(error) : resolve();
		}

		function leave(to) {
			if (isLeaving) {
				return;
			}

			isLeaving = true;
			delete root.dataset.on;
			delete document.documentElement.dataset.game;
			runner.hidden = true;
			end.hidden = true;
			delete news.dataset.shown;
			scoreText.textContent = '';

			for (const animation of dropped) {
				animation.reverse();
			}

			setTimeout(() => {
				finish();

				if (to) {
					location.href = to;
				}
			}, 950);
		}

		function step(now) {
			frame = requestAnimationFrame(step);

			// The time of a frame can be a little before the time the game started.
			const passed = Math.max(now - last, 0) / 1000;
			last = now;

			if (now - started < fallTime || isLeaving) {
				return;
			}

			if (!('on' in root.dataset)) {
				root.dataset.on = '';
				document.documentElement.dataset.game = '';
				setTimeout(() => runner.hidden = true, 200);
				show(isTouch ? 'tap to jump, hold for higher, swipe down to dive' : 'press to jump, hold to jump higher', 'Nine Lives', 'three left. the other six went in production', 3000);
			}

			owed = Math.min(owed + passed, 0.05);
			const ticks = hasWon ? 0 : Math.floor(owed / tick);
			owed = hasWon ? 0 : owed - ticks * tick;
			let events;

			try {
				events = blood.nl_frame(game, 1, pixels, width * height, width, height, ticks);
			} catch (error) {
				finish(error);
				return;
			}

			context.putImageData(picture, 0, 0);
			scoreText.textContent = read(0).toLocaleString('en');
			document.documentElement.style.setProperty('--sky', skies[read(3)]);
			root.style.setProperty('--soil', soils[read(3)]);

			if (isLoud && events) {
				sounds.play(events, read(6));
			}

			if (events & did.win) {
				hasWon = true;
				overAt = now;
				showEnd();
			} else if (events & did.boss) {
				show(...boss, 2600);
			} else if (events & did.bossHit) {
				show(...bossHits[read(8)], 1300);
			} else if (events & did.world) {
				show(...worlds[read(3)]);
			} else if (events & did.power) {
				found.add(read(5));
				show('', powers[read(5)][0], powers[read(5)][1], 1500);
			}

			if (events & did.end) {
				isOver = true;
				overAt = now;
				setTimeout(() => isLeaving || showEnd(), 900);
			}
		}

		function push() {
			// Not at once, so a jump that came too late does not skip the score.
			if (!isOver && !hasWon) {
				blood.nl_input(game, 1, press);
			} else if (!end.hidden && performance.now() - overAt > 1300) {
				goOn();
			}
		}

		const isControl = target => Boolean(target.closest?.('button, a'));
		const jumpKeys = new Set(['Space', 'ArrowUp', 'KeyW']);

		addEventListener('keydown', event => {
			if (event.code === 'Escape') {
				leave();
				return;
			}

			// The button in focus after a run answers to space by itself.
			if (event.metaKey || event.ctrlKey || (isControl(event.target) && event.code === 'Space')) {
				return;
			}

			if (jumpKeys.has(event.code)) {
				event.preventDefault();
				event.repeat || push();
			} else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
				event.preventDefault();
				event.repeat || blood.nl_input(game, 1, dive);
			}
		}, {signal});

		addEventListener('keyup', event => {
			if (jumpKeys.has(event.code)) {
				blood.nl_input(game, 1, release);
			}
		}, {signal});

		let touchedAt;

		root.addEventListener('pointerdown', event => {
			if (!isControl(event.target) && end.hidden) {
				event.preventDefault();
				touchedAt = event.clientY;
				push();
			}
		}, {signal});

		root.addEventListener('pointermove', event => {
			if (event.pointerType !== 'mouse' && event.clientY - touchedAt > swipe) {
				touchedAt = undefined;
				blood.nl_input(game, 1, dive);
			}
		}, {signal});

		// A phone keeps the sound off until a finger lifts, and after a call.
		addEventListener('pointerup', () => sounds.audio.state === 'running' || sounds.audio.resume(), {signal});

		for (const name of ['pointerup', 'pointercancel', 'blur']) {
			addEventListener(name, () => blood.nl_input(game, 1, release), {signal});
		}

		soundToggle.addEventListener('click', () => {
			isLoud = !isLoud;
			soundToggle.setAttribute('aria-pressed', String(isLoud));
			setMusic(isLoud);
			root.focus({preventScroll: true});
		}, {signal});

		root.querySelector('[data-game-leave]').addEventListener('click', () => leave(), {signal});
		end.querySelector('[data-game-contact]').addEventListener('click', event => {
			event.preventDefault();
			leave(event.currentTarget.href);
		}, {signal});
		again.addEventListener('click', () => restart(0), {signal});
		resume.addEventListener('click', goOn, {signal});
		root.addEventListener('contextmenu', event => event.preventDefault(), {signal});
		addEventListener('beat', () => blood.nl_beat(game, 1), {signal});
		addEventListener('resize', resize, {signal});

		// The browser stops the frames of a hidden tab, so the time away is skipped.
		document.addEventListener('visibilitychange', () => {
			last = performance.now();
		}, {signal});

		frame = requestAnimationFrame(step);
	});
}
