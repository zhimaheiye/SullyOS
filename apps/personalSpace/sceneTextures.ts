import * as T from 'three';

export function roomRandom(seed: number) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

export function paintedTexture(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context) paint(context);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function textureGrain(c: CanvasRenderingContext2D, count: number, seed: number) {
    const rng = roomRandom(seed);
    for (let i = 0; i < count; i++) {
        c.fillStyle = i % 2 ? 'rgba(253,246,226,.19)' : 'rgba(65,42,32,.10)';
        c.fillRect(rng() * c.canvas.width, rng() * c.canvas.height, .7 + rng() * 2, .7 + rng() * 2);
    }
}

export function woodTexture(floor = false) {
    const rng = roomRandom(158);
    return paintedTexture(512, 512, c => {
        const panels = floor ? 12 : 1;
        for (let row = 0; row < panels; row++) {
            const x = row * 512 / panels, span = 512 / panels;
            for (let y = -96 + (row * 63 % 90); y < 512; y += 118) {
                if (!floor && y !== -96) break;
                const shade = Math.round(190 + rng() * 32);
                c.fillStyle = `rgb(${shade},${shade - 13},${shade - 27})`;
                c.fillRect(x, floor ? y : 0, span, floor ? 118 : 512);
                if (floor) {
                    c.fillStyle = 'rgba(82,57,40,.26)';
                    c.fillRect(x, y, span, 1.3);
                    c.fillRect(x, y, 1.1, 118);
                    c.fillStyle = 'rgba(250,237,216,.28)';
                    c.fillRect(x + 1.1, y + 1.3, span - 1, .8);
                }
            }
            for (let line = 0; line < (floor ? 75 : 780); line++) {
                const u = x + rng() * span, y = rng() * 514, length = 8 + rng() * (floor ? 155 : 280);
                c.beginPath();
                c.moveTo(u, y);
                c.bezierCurveTo(u + rng() * 7, y + length * .36, u - rng() * 8, y + length * .64, u + rng() * 4, y + length);
                c.lineWidth = .13 + rng() * 1.35;
                c.strokeStyle = line % 3 === 0 ? `rgba(59,38,28,${.025 + rng() * .115})` : `rgba(255,247,221,${.025 + rng() * .14})`;
                c.stroke();
            }
        }
        textureGrain(c, 6200, 31);
    });
}

export function clothTexture(woven = false) {
    return paintedTexture(256, 256, c => {
        c.fillStyle = '#ded6bd';
        c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 256; i += woven ? 4 : 3) {
            c.fillStyle = i % 3 === 0 ? '#f2e9d6' : '#c5bcaa';
            c.fillRect(i, 0, 1, 256);
            c.globalAlpha = .52;
            c.fillRect(0, i, 256, 1);
            c.globalAlpha = 1;
        }
        if (woven) {
            c.strokeStyle = '#8c785a';
            c.lineWidth = 2;
            c.strokeRect(9, 9, 238, 238);
            c.strokeRect(16, 16, 224, 224);
            for (let y = 31; y <= 238; y += 20) for (let x = 31; x <= 238; x += 20) {
                c.beginPath();
                c.moveTo(x, y - 3);
                c.lineTo(x + 4, y);
                c.lineTo(x, y + 3);
                c.lineTo(x - 4, y);
                c.closePath();
                c.globalAlpha = .5;
                c.stroke();
            }
            c.globalAlpha = 1;
        }
        textureGrain(c, 4600, 37);
    });
}

function ginkgo(c: CanvasRenderingContext2D, x: number, y: number, s: number, turn: number, color: string) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(s, s);
    c.fillStyle = color;
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6, 42);
    c.quadraticCurveTo(5, 20, 0, 0);
    c.stroke();
    c.beginPath();
    c.moveTo(0, 2);
    c.bezierCurveTo(-17, -5, -40, -16, -31, -26);
    c.bezierCurveTo(-27, -32, -18, -31, -16, -30);
    c.bezierCurveTo(-10, -39, -4, -39, 1, -32);
    c.bezierCurveTo(12, -41, 17, -30, 18, -28);
    c.bezierCurveTo(38, -31, 43, -12, 0, 2);
    c.fill();
    c.strokeStyle = '#fae8a2';
    c.globalAlpha = .57;
    c.lineWidth = .7;
    for (let i = -5; i <= 5; i++) {
        c.beginPath();
        c.moveTo(0, 1);
        c.quadraticCurveTo(i * 4, -13, i * 5.8, -32 + Math.abs(i) * 1.4);
        c.stroke();
    }
    c.restore();
}

export function bookTexture(cover: string, page?: number, note = false) {
    return paintedTexture(384, 512, c => {
        const paper = page !== undefined;
        c.fillStyle = paper ? '#f5e9cf' : cover;
        c.fillRect(0, 0, 384, 512);
        textureGrain(c, 7800, 71);
        if (!paper) {
            c.strokeStyle = '#bca56a';
            c.lineWidth = 3;
            c.strokeRect(21, 20, 342, 472);
            c.lineWidth = 1;
            c.strokeRect(28, 28, 328, 456);
            ginkgo(c, 195, 234, 2.8, .24, '#bea36b');
            ginkgo(c, 183, 275, 1.46, -.9, '#a99460');
            return;
        }
        c.strokeStyle = 'rgba(117,92,61,.30)';
        c.lineWidth = 1;
        c.strokeRect(21, 19, 342, 465);
        ginkgo(c, note ? 245 : 105, note ? 368 : 244, 1.75, note ? .33 : -.16, '#ba9b54');
        ginkgo(c, note ? 271 : 159, note ? 392 : 195, 1.4, .8, '#c8a95c');
        ginkgo(c, note ? 201 : 108, note ? 399 : 342, 1.27, -.78, '#a9a568');
        c.fillStyle = '#978165';
        c.textAlign = 'center';
        c.font = '18px Georgia, serif';
        c.fillText(String(page + 1), 192, 468);
        if (note) {
            c.translate(204, 158);
            c.rotate(-.14);
            c.fillStyle = 'rgba(98,72,46,.18)';
            c.fillRect(-102, -38, 230, 112);
            c.fillStyle = '#f9df9d';
            c.fillRect(-114, -44, 230, 112);
            c.fillStyle = '#a38050';
            c.fillRect(-94, -14, 104, 2);
            c.fillRect(-94, 2, 154, 2);
            c.fillRect(-94, 18, 119, 2);
        }
    });
}

export function screenTexture(app: string | undefined, theme: string) {
    return paintedTexture(640, 400, c => {
        c.fillStyle = theme === 'fantasy' ? '#cbdad6' : '#f4ead8';
        c.fillRect(0, 0, 640, 400);
        c.fillStyle = '#dcd4c5';
        c.fillRect(0, 0, 640, 44);
        ['#c58c74', '#d7b784', '#97a487'].forEach((color, index) => {
            c.fillStyle = color;
            c.beginPath();
            c.arc(20 + index * 18, 22, 5.5, 0, Math.PI * 2);
            c.fill();
        });
        c.fillStyle = '#fbf3e7';
        c.fillRect(88, 13, 520, 18);
        if (app === 'box' || app === 'both' || app === 'feed') {
            c.fillStyle = '#554735';
            c.textAlign = 'center';
            c.font = '600 50px "Noto Serif SC", serif';
            c.fillText(app === 'feed' ? '个人主页' : '提问箱', 320, 147);
        }
        c.strokeStyle = '#9d7952';
        c.lineWidth = 3;
        c.strokeRect(255, 180, 130, 78);
        c.beginPath();
        c.moveTo(255, 180);
        c.lineTo(320, 227);
        c.lineTo(385, 180);
        c.stroke();
        c.fillStyle = '#d0c2ac';
        [204, 154, 180].forEach((width, i) => c.fillRect(320 - width / 2, 293 + i * 15, width, 5));
    });
}

export function outdoorsTexture(theme: string, night: boolean) {
    const rng = roomRandom(4379);
    return paintedTexture(768, 640, c => {
        const sky = c.createLinearGradient(0, 0, 0, 640);
        sky.addColorStop(0, night ? '#212e50' : '#86b9d7');
        sky.addColorStop(1, night ? '#76919f' : '#e5e9bc');
        c.fillStyle = sky;
        c.fillRect(0, 0, 768, 640);
        for (let i = 0; i < (night ? 70 : 23); i++) {
            c.fillStyle = night ? '#ecedcb' : 'rgba(255,250,219,.56)';
            c.beginPath();
            c.ellipse(rng() * 768, rng() * 330, night ? 1 + rng() * 2 : 40 + rng() * 110, night ? 1.8 : 7 + rng() * 17, 0, 0, Math.PI * 2);
            c.fill();
        }
        if (theme === 'office') {
            for (let i = 0; i < 18; i++) {
                const x = i * 46, y = 340 + rng() * 175;
                c.fillStyle = ['#879b9b', '#95a6a2', '#a0ac9a', '#738a89'][i % 4];
                c.fillRect(x, y, 22 + rng() * 30, 640 - y);
                c.fillStyle = night ? '#e1b884' : '#b9c2ac';
                for (let yy = y + 10; yy < 640; yy += 16) for (const xx of [x + 6, x + 17]) c.fillRect(xx, yy, 4, 7);
            }
        } else {
            const colors = night ? ['#223c3d', '#345154', '#4d6760', '#677b68'] : ['#7f9b70', '#91aa71', '#b9c786', '#d2d995', '#6c8c69'];
            for (let branch = 0; branch < 19; branch++) {
                const x = rng() * 900 - 60, y = branch < 13 ? 360 + rng() * 270 : rng() * 132;
                for (let i = 0; i < 85; i++) {
                    const radius = Math.sqrt(rng()) * (42 + branch % 5 * 17), angle = rng() * Math.PI * 2;
                    c.fillStyle = colors[Math.floor(rng() * colors.length)];
                    c.beginPath();
                    c.ellipse(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 5 + rng() * 21, 3 + rng() * 10, angle, 0, Math.PI * 2);
                    c.fill();
                }
            }
        }
        textureGrain(c, 8500, 81);
    });
}
