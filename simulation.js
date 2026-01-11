const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');

let width, height;
let slimes = [];

// Physics Config
const gravity = 0.5;
const friction = 0.98;
const bounce = 0.9;
const stiffness = 0.05; // Spring stiffness

// Interaction
let isMouseDown = false;
let mouseX, mouseY;
let dragRadius = 100;
let dragStrength = 0.5;

class Point {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.oldx = x;
        this.oldy = y;
        this.pinned = false;
    }

    update() {
        if (this.pinned) return;
        
        const vx = (this.x - this.oldx) * friction;
        const vy = (this.y - this.oldy) * friction;

        this.oldx = this.x;
        this.oldy = this.y;

        this.x += vx;
        this.y += vy;
        this.y += gravity;

        // Wall Constraints
        if (this.x > width) { this.x = width; this.oldx = this.x + vx * bounce; }
        if (this.x < 0) { this.x = 0; this.oldx = this.x + vx * bounce; }
        if (this.y > height) { this.y = height; this.oldy = this.y + vy * bounce; }
        if (this.y < 0) { this.y = 0; this.oldy = this.y + vy * bounce; }
    }
}

class Stick {
    constructor(p0, p1, length = null) {
        this.p0 = p0;
        this.p1 = p1;
        this.length = length || Math.hypot(p1.x - p0.x, p1.y - p0.y);
    }

    update() {
        const dx = this.p1.x - this.p0.x;
        const dy = this.p1.y - this.p0.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const diff = this.length - dist;
        const percent = (diff / dist) / 2;
        const offsetx = dx * percent * stiffness;
        const offsety = dy * percent * stiffness; // Stiffness factor applied via iterations

        if (!this.p0.pinned) {
            this.p0.x -= offsetx;
            this.p0.y -= offsety;
        }
        if (!this.p1.pinned) {
            this.p1.x += offsetx;
            this.p1.y += offsety;
        }
    }
}

class Slime {
    constructor(x, y, radius, color, segments = 12) {
        this.points = [];
        this.sticks = [];
        this.color = color;
        this.radius = radius;

        // Central point
        const center = new Point(x, y);
        this.points.push(center);

        // Outer ring
        for (let i = 0; i < segments; i++) {
            const angle = (Math.PI * 2 / segments) * i;
            const px = x + Math.cos(angle) * radius;
            const py = y + Math.sin(angle) * radius;
            this.points.push(new Point(px, py));
        }

        // Connect Center to Ring (Spokes)
        for (let i = 1; i < this.points.length; i++) {
            this.sticks.push(new Stick(this.points[0], this.points[i]));
        }

        // Connect Ring points (Perimeter)
        for (let i = 1; i < this.points.length; i++) {
            const p1 = this.points[i];
            const p2 = this.points[i % segments + 1 === 1 ? 1 : i + 1]; // Next point, wrap around to 1
            // Actually index logic: 1->2, 2->3, ..., last->1
            const nextIndex = (i === this.points.length - 1) ? 1 : i + 1;
            this.sticks.push(new Stick(this.points[i], this.points[nextIndex]));
        }

        // Cross bracing for stability (optional)
    }

    update() {
        // Update Points
        this.points.forEach(p => p.update());

        // Update Sticks (Constraint Solving - multiple iterations for stiffness)
        for (let i = 0; i < 3; i++) {
            this.sticks.forEach(s => s.update());
        }

        // Mouse Interaction
        if (isMouseDown) {
            this.points.forEach(p => {
                const dx = p.x - mouseX;
                const dy = p.y - mouseY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < dragRadius) {
                    const force = (1 - dist / dragRadius) * dragStrength;
                    // Pull towards mouse
                    p.x -= (dx * force);
                    p.y -= (dy * force);
                }
            });
        }
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        
        this.points.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 25, 0, Math.PI * 2); // Large radius for Gooey blend
            ctx.fill();
        });
    }
}

function init() {
    resize();
    slimes = [];
    const colors = ['#00ffcc', '#ff00cc', '#ccff00', '#00ccff'];
    
    // Create multiple slimes
    for (let i = 0; i < 4; i++) {
        slimes.push(
            new Slime(
                width/2 + (Math.random()-0.5)*200, 
                height/3 + Math.random()*100, 
                60 + Math.random()*20, 
                colors[i % colors.length]
            )
        );
    }
}

function resetWorld() {
    init();
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function update() {
    ctx.clearRect(0, 0, width, height);

    slimes.forEach(slime => {
        slime.update();
        slime.draw(ctx);
    });
    
    // Slime-Slime Collision (Simple Point Repulsion)
    // For each point in slime A vs each point in slime B
    // Optimization: Just check centers or simplify? 
    // For realistic interaction, we need point-point repulsion generally.
    
    for (let i = 0; i < slimes.length; i++) {
        for (let j = i + 1; j < slimes.length; j++) {
            const s1 = slimes[i];
            const s2 = slimes[j];
            
            // Check distances between all points (computationally heavy but accurate for few slimes)
            for (let p1 of s1.points) {
                for (let p2 of s2.points) {
                    const dx = p1.x - p2.x;
                    const dy = p1.y - p2.y;
                    const distSq = dx*dx + dy*dy;
                    const minDist = 40; // Collision radius sum (20+20)
                    
                    if (distSq < minDist * minDist && distSq > 0.1) {
                        const dist = Math.sqrt(distSq);
                        const overlap = minDist - dist;
                        const force = overlap * 0.5; // push apart
                        const nx = dx / dist;
                        const ny = dy / dist;
                        
                        p1.x += nx * force;
                        p1.y += ny * force;
                        p2.x -= nx * force;
                        p2.y -= ny * force;
                    }
                }
            }
        }
    }

    requestAnimationFrame(update);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', e => { isMouseDown = true; mouseX = e.clientX; mouseY = e.clientY; });
window.addEventListener('mousemove', e => { mouseX = e.clientX; mouseY = e.clientY; });
window.addEventListener('mouseup', () => { isMouseDown = false; });
// Touch support omitted for brevity but follows same pattern

init();
update();
