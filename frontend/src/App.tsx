import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import { getRanking, logIn, signUp, type RankingRow } from "./api";

type Enemy = {
  id: number;
  x: number;
  y: number;
  hp: number;
  speed: number;
  kind: "goblin" | "skeleton" | "slime";
  spriteKey: "enemy-goblin" | "enemy-skeleton" | "enemy-slime";
  aiCooldown: number;
  dirX: number;
  dirY: number;
  walkTime: number;
};

type Attack = {
  x: number;
  y: number;
  radius: number;
  ttl: number;
  life: number;
  angle: number;
};

type Drop = {
  id: number;
  x: number;
  y: number;
  name: string;
  rarity: "common" | "magic" | "rare";
};

type Obstacle = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

type EnemyShot = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
};

type HudState = {
  hp: number;
  maxHp: number;
  exp: number;
  level: number;
  kills: number;
};

const WORLD_WIDTH = 1800;
const WORLD_HEIGHT = 1200;
const ENEMY_COUNT = 8;
const PICKUP_RADIUS = 26;
const MOUSE_STOP_DISTANCE = 8;
const OBSTACLE_COUNT = 10;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const randomEnemy = (id: number): Enemy => ({
  kind: id % 3 === 0 ? "skeleton" : id % 3 === 1 ? "goblin" : "slime",
  spriteKey: id % 3 === 0 ? "enemy-skeleton" : id % 3 === 1 ? "enemy-goblin" : "enemy-slime",
  id,
  x: Math.random() * WORLD_WIDTH,
  y: Math.random() * WORLD_HEIGHT,
  hp: 35,
  speed: 36 + Math.random() * 42,
  aiCooldown: 0,
  dirX: 1,
  dirY: 0,
  walkTime: Math.random() * 10
});

const randomDrop = (x: number, y: number, id: number): Drop => {
  const roll = Math.random();
  if (roll < 0.62) {
    return { id, x, y, name: "ゴールドコイン", rarity: "common" };
  }
  if (roll < 0.9) {
    return { id, x, y, name: "魔力の欠片", rarity: "magic" };
  }
  return { id, x, y, name: "レアコア", rarity: "rare" };
};

const dropColor = (rarity: Drop["rarity"]) => {
  if (rarity === "magic") return "#57b4ff";
  if (rarity === "rare") return "#f0be54";
  return "#a6c78f";
};

const enemyLegSpriteByKind = (kind: Enemy["kind"]) => {
  if (kind === "skeleton") return "enemy-legs-skeleton";
  if (kind === "slime") return "enemy-legs-slime";
  return "enemy-legs-goblin";
};

const generateObstacles = (): Obstacle[] =>
  Array.from({ length: OBSTACLE_COUNT }, (_, i) => ({
    id: i + 1,
    x: 160 + Math.random() * (WORLD_WIDTH - 320),
    y: 130 + Math.random() * (WORLD_HEIGHT - 260),
    w: 70 + Math.random() * 45,
    h: 55 + Math.random() * 40
  }));

const resolveCircleVsRect = (
  x: number,
  y: number,
  radius: number,
  rect: Obstacle
): { x: number; y: number } => {
  const nearestX = clamp(x, rect.x - rect.w / 2, rect.x + rect.w / 2);
  const nearestY = clamp(y, rect.y - rect.h / 2, rect.y + rect.h / 2);
  const dx = x - nearestX;
  const dy = y - nearestY;
  const dist = Math.hypot(dx, dy);
  if (dist >= radius || dist === 0) {
    return { x, y };
  }
  const push = radius - dist;
  return {
    x: x + (dx / dist) * push,
    y: y + (dy / dist) * push
  };
};

function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef(new Set<string>());
  const enemiesRef = useRef<Enemy[]>(Array.from({ length: ENEMY_COUNT }, (_, i) => randomEnemy(i + 1)));
  const attacksRef = useRef<Attack[]>([]);
  const enemyShotsRef = useRef<EnemyShot[]>([]);
  const dropsRef = useRef<Drop[]>([]);
  const obstaclesRef = useRef<Obstacle[]>(generateObstacles());
  const mouseTargetRef = useRef<{ x: number; y: number } | null>(null);
  const dropIdRef = useRef(1);
  const enemyShotIdRef = useRef(1);
  const spritesRef = useRef<Record<string, HTMLImageElement>>({});
  const hasSprite = (key: string) => {
    const img = spritesRef.current[key];
    return Boolean(img && img.complete && img.naturalWidth > 0);
  };

  const playerRef = useRef({
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    r: 18,
    speed: 210,
    hp: 100,
    maxHp: 100,
    exp: 0,
    level: 1,
    kills: 0,
    hitCooldown: 0,
    attackCooldown: 0,
    dirX: 1,
    dirY: 0,
    walkTime: 0
  });

  const [hud, setHud] = useState<HudState>({ hp: 100, maxHp: 100, exp: 0, level: 1, kills: 0 });
  const [gameOver, setGameOver] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("diablo_token"));
  const [userEmail, setUserEmail] = useState<string>(() => localStorage.getItem("diablo_email") ?? "");
  const [authMessage, setAuthMessage] = useState<string>("");

  const [sortBy, setSortBy] = useState<"level" | "exp">("level");
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [rankingError, setRankingError] = useState<string>("");
  const [lootBag, setLootBag] = useState<Record<string, number>>({});

  const isAuthed = useMemo(() => Boolean(token), [token]);

  const refreshRanking = async (nextSortBy = sortBy) => {
    try {
      const data = await getRanking(nextSortBy, 10);
      setRanking(data.rankings);
      setRankingError("");
    } catch (error) {
      setRankingError(error instanceof Error ? error.message : "ランキングの取得に失敗しました。");
    }
  };

  useEffect(() => {
    void refreshRanking(sortBy);
  }, [sortBy]);

  useEffect(() => {
    const spriteEntries = [
      ["hero", "/sprites/cc0/hero.png"],
      ["player-legs", "/sprites/cc0/player-legs.png"],
      ["enemy-legs-goblin", "/sprites/cc0/enemy-legs-goblin.png"],
      ["enemy-legs-skeleton", "/sprites/cc0/enemy-legs-skeleton.png"],
      ["enemy-legs-slime", "/sprites/cc0/enemy-legs-slime.svg"],
      ["slash-fx", "/sprites/cc0/slash-fx.png"],
      ["enemy-goblin", "/sprites/cc0/enemy-goblin.png"],
      ["enemy-skeleton", "/sprites/cc0/enemy-skeleton.png"],
      ["enemy-slime", "/sprites/cc0/enemy-slime.png"],
      ["drop-common", "/sprites/cc0/drop-common.png"],
      ["drop-magic", "/sprites/cc0/drop-magic.png"],
      ["drop-rare", "/sprites/cc0/drop-rare.png"],
      ["floor", "/sprites/floor-tile.svg"]
    ] as const;

    for (const [key, src] of spriteEntries) {
      const image = new Image();
      image.onerror = () => {
        console.warn("sprite load failed:", src);
      };
      image.src = src;
      spritesRef.current[key] = image;
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
        event.preventDefault();
      }
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        mouseTargetRef.current = null;
      }
      keysRef.current.add(key);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.key.toLowerCase());
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let lastTime = performance.now();

    const render = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.033);
      lastTime = time;

      const p = playerRef.current;
      ctx.imageSmoothingEnabled = false;
      let isMovingNow = false;

      if (!gameOver) {
        let dx = 0;
        let dy = 0;
        if (keysRef.current.has("w") || keysRef.current.has("arrowup")) dy -= 1;
        if (keysRef.current.has("s") || keysRef.current.has("arrowdown")) dy += 1;
        if (keysRef.current.has("a") || keysRef.current.has("arrowleft")) dx -= 1;
        if (keysRef.current.has("d") || keysRef.current.has("arrowright")) dx += 1;

        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          const dirX = dx / len;
          const dirY = dy / len;
          p.x += dirX * p.speed * dt;
          p.y += dirY * p.speed * dt;
          p.dirX = dirX;
          p.dirY = dirY;
          isMovingNow = true;
        } else if (mouseTargetRef.current) {
          const tx = mouseTargetRef.current.x;
          const ty = mouseTargetRef.current.y;
          const mvx = tx - p.x;
          const mvy = ty - p.y;
          const dist = Math.hypot(mvx, mvy);
          if (dist <= MOUSE_STOP_DISTANCE) {
            mouseTargetRef.current = null;
          } else {
            const dirX = mvx / dist;
            const dirY = mvy / dist;
            p.x += dirX * p.speed * dt;
            p.y += dirY * p.speed * dt;
            p.dirX = dirX;
            p.dirY = dirY;
            isMovingNow = true;
          }
        }

        p.x = clamp(p.x, p.r, WORLD_WIDTH - p.r);
        p.y = clamp(p.y, p.r, WORLD_HEIGHT - p.r);
        for (const obstacle of obstaclesRef.current) {
          const solved = resolveCircleVsRect(p.x, p.y, p.r, obstacle);
          p.x = solved.x;
          p.y = solved.y;
        }
        p.hitCooldown = Math.max(0, p.hitCooldown - dt);
        p.attackCooldown = Math.max(0, p.attackCooldown - dt);

        if (keysRef.current.has(" ") && p.attackCooldown <= 0) {
          const attackLife = 0.16;
          attacksRef.current.push({
            x: p.x,
            y: p.y,
            radius: 66,
            ttl: attackLife,
            life: attackLife,
            angle: Math.atan2(p.dirY, p.dirX) + (Math.random() - 0.5) * 0.45
          });
          p.attackCooldown = 0.36;
        }

        for (const enemy of enemiesRef.current) {
          const vx = p.x - enemy.x;
          const vy = p.y - enemy.y;
          const dist = Math.max(1, Math.hypot(vx, vy));
          enemy.aiCooldown = Math.max(0, enemy.aiCooldown - dt);
          const prevX = enemy.x;
          const prevY = enemy.y;

          if (enemy.kind === "goblin") {
            enemy.x += (vx / dist) * enemy.speed * dt * 1.25;
            enemy.y += (vy / dist) * enemy.speed * dt * 1.25;
          } else if (enemy.kind === "skeleton") {
            if (dist > 190) {
              enemy.x += (vx / dist) * enemy.speed * dt;
              enemy.y += (vy / dist) * enemy.speed * dt;
            } else if (dist < 135) {
              enemy.x -= (vx / dist) * enemy.speed * dt * 0.85;
              enemy.y -= (vy / dist) * enemy.speed * dt * 0.85;
            }

            if (enemy.aiCooldown <= 0 && dist < 280) {
              const svx = (vx / dist) * 220;
              const svy = (vy / dist) * 220;
              enemyShotsRef.current.push({
                id: enemyShotIdRef.current++,
                x: enemy.x,
                y: enemy.y,
                vx: svx,
                vy: svy,
                ttl: 2.4
              });
              enemy.aiCooldown = 1.35;
            }
          } else {
            if (enemy.aiCooldown <= 0 && dist < 180) {
              enemy.x += (vx / dist) * 90;
              enemy.y += (vy / dist) * 90;
              enemy.aiCooldown = 1.6;
            } else {
              enemy.x += (vx / dist) * enemy.speed * dt * 0.8;
              enemy.y += (vy / dist) * enemy.speed * dt * 0.8;
            }
          }

          const mdx = enemy.x - prevX;
          const mdy = enemy.y - prevY;
          const mDist = Math.hypot(mdx, mdy);
          if (mDist > 0.001) {
            enemy.dirX = mdx / mDist;
            enemy.dirY = mdy / mDist;
            enemy.walkTime += dt * (5 + enemy.speed * 0.015);
          }

          for (const obstacle of obstaclesRef.current) {
            const solved = resolveCircleVsRect(enemy.x, enemy.y, 12, obstacle);
            enemy.x = solved.x;
            enemy.y = solved.y;
          }

          if (dist < p.r + 13 && p.hitCooldown <= 0) {
            const hitDamage = enemy.kind === "skeleton" ? 5 : enemy.kind === "slime" ? 7 : 10;
            p.hp = Math.max(0, p.hp - hitDamage);
            p.hitCooldown = 0.55;
          }
        }

        enemyShotsRef.current = enemyShotsRef.current.filter((shot) => {
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          shot.ttl -= dt;
          if (shot.ttl <= 0) return false;

          for (const obstacle of obstaclesRef.current) {
            const inside =
              shot.x >= obstacle.x - obstacle.w / 2 &&
              shot.x <= obstacle.x + obstacle.w / 2 &&
              shot.y >= obstacle.y - obstacle.h / 2 &&
              shot.y <= obstacle.y + obstacle.h / 2;
            if (inside) return false;
          }

          const distToPlayer = Math.hypot(shot.x - p.x, shot.y - p.y);
          if (distToPlayer <= p.r + 6) {
            if (p.hitCooldown <= 0) {
              p.hp = Math.max(0, p.hp - 6);
              p.hitCooldown = 0.28;
            }
            return false;
          }
          return true;
        });

        for (const attack of attacksRef.current) {
          attack.ttl -= dt;
          for (const enemy of enemiesRef.current) {
            const dist = Math.hypot(enemy.x - attack.x, enemy.y - attack.y);
            if (dist <= attack.radius + 12) {
              enemy.hp -= 24 + p.level * 3;
            }
          }
        }

        attacksRef.current = attacksRef.current.filter((a) => a.ttl > 0);

        enemiesRef.current = enemiesRef.current.map((enemy) => {
          if (enemy.hp > 0) return enemy;

          p.exp += 12;
          p.kills += 1;
          dropsRef.current.push(randomDrop(enemy.x, enemy.y, dropIdRef.current++));
          const nextLevelExp = p.level * 80;
          if (p.exp >= nextLevelExp) {
            p.exp -= nextLevelExp;
            p.level += 1;
            p.maxHp += 15;
            p.hp = p.maxHp;
          }

          return randomEnemy(enemy.id);
        });

        const pickedNames: string[] = [];
        dropsRef.current = dropsRef.current.filter((drop) => {
          const dist = Math.hypot(drop.x - p.x, drop.y - p.y);
          if (dist <= PICKUP_RADIUS) {
            pickedNames.push(drop.name);
            return false;
          }
          return true;
        });
        if (pickedNames.length > 0) {
          setLootBag((prev) => {
            const next = { ...prev };
            for (const name of pickedNames) {
              next[name] = (next[name] ?? 0) + 1;
            }
            return next;
          });
        }

        if (p.hp <= 0) {
          setGameOver(true);
        }
      }
      if (isMovingNow && !gameOver) {
        p.walkTime += dt * 13;
      }

      setHud({ hp: p.hp, maxHp: p.maxHp, exp: p.exp, level: p.level, kills: p.kills });

      const cameraX = clamp(p.x - canvas.width / 2, 0, WORLD_WIDTH - canvas.width);
      const cameraY = clamp(p.y - canvas.height / 2, 0, WORLD_HEIGHT - canvas.height);

      const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      bg.addColorStop(0, "#081b16");
      bg.addColorStop(1, "#142b24");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const floorTile = spritesRef.current["floor"];
      if (hasSprite("floor") && floorTile) {
        const pattern = ctx.createPattern(floorTile, "repeat");
        if (pattern) {
          ctx.save();
          ctx.translate(-(cameraX % 64), -(cameraY % 64));
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, canvas.width + 64, canvas.height + 64);
          ctx.restore();
        }
      }

      ctx.strokeStyle = "rgba(196, 255, 227, 0.08)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= WORLD_WIDTH; gx += 60) {
        ctx.beginPath();
        ctx.moveTo(gx - cameraX, -cameraY);
        ctx.lineTo(gx - cameraX, WORLD_HEIGHT - cameraY);
        ctx.stroke();
      }
      for (let gy = 0; gy <= WORLD_HEIGHT; gy += 60) {
        ctx.beginPath();
        ctx.moveTo(-cameraX, gy - cameraY);
        ctx.lineTo(WORLD_WIDTH - cameraX, gy - cameraY);
        ctx.stroke();
      }

      for (const obstacle of obstaclesRef.current) {
        const ox = obstacle.x - obstacle.w / 2 - cameraX;
        const oy = obstacle.y - obstacle.h / 2 - cameraY;
        const rockGrad = ctx.createLinearGradient(ox, oy, ox + obstacle.w, oy + obstacle.h);
        rockGrad.addColorStop(0, "#4a5b54");
        rockGrad.addColorStop(1, "#2a3530");
        ctx.fillStyle = rockGrad;
        ctx.fillRect(ox, oy, obstacle.w, obstacle.h);
        ctx.strokeStyle = "rgba(191, 224, 207, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox, oy, obstacle.w, obstacle.h);
      }

      const bob = Math.sin(time * 0.01) * 1.4;
      for (const enemy of enemiesRef.current) {
        const ex = enemy.x - cameraX;
        const ey = enemy.y - cameraY + bob;
        const legsImage = spritesRef.current[enemyLegSpriteByKind(enemy.kind)];
        if (hasSprite(enemyLegSpriteByKind(enemy.kind)) && legsImage) {
          const frameWidth = 12;
          const frameHeight = 17;
          const frameCount = Math.floor(legsImage.width / frameWidth);
          const frameIndex = frameCount > 0 ? Math.floor(enemy.walkTime) % frameCount : 0;
          const angle = Math.atan2(enemy.dirY, enemy.dirX);
          ctx.save();
          ctx.translate(ex, ey + 6);
          ctx.rotate(angle);
          ctx.drawImage(
            legsImage,
            frameIndex * frameWidth,
            0,
            frameWidth,
            frameHeight,
            -10,
            -8,
            20,
            16
          );
          ctx.restore();
        }

        const enemyImage = spritesRef.current[enemy.spriteKey];
        if (hasSprite(enemy.spriteKey) && enemyImage) {
          ctx.drawImage(enemyImage, ex - 20, ey - 30, 40, 40);
        } else {
          ctx.fillStyle = "#b14a3e";
          ctx.beginPath();
          ctx.arc(ex, ey, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const drop of dropsRef.current) {
        const dx = drop.x - cameraX;
        const dy = drop.y - cameraY;
        const dropKey =
          drop.rarity === "magic" ? "drop-magic" : drop.rarity === "rare" ? "drop-rare" : "drop-common";
        const dropImage = spritesRef.current[dropKey];
        if (hasSprite(dropKey) && dropImage) {
          ctx.drawImage(dropImage, dx - 10, dy - 10, 20, 20);
        } else {
          ctx.fillStyle = dropColor(drop.rarity);
          ctx.beginPath();
          ctx.arc(dx, dy, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(0,0,0,0.45)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      for (const shot of enemyShotsRef.current) {
        const sx = shot.x - cameraX;
        const sy = shot.y - cameraY;
        ctx.fillStyle = "#d8e4ff";
        ctx.beginPath();
        ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#5f7bb4";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      for (const attack of attacksRef.current) {
        const fx = spritesRef.current["slash-fx"];
        const ax = attack.x - cameraX;
        const ay = attack.y - cameraY;
        if (hasSprite("slash-fx") && fx) {
          const frameWidth = 10;
          const frameHeight = 10;
          const frameCount = Math.max(1, Math.floor(fx.width / frameWidth));
          const progress = 1 - attack.ttl / attack.life;
          const frameIndex = Math.min(frameCount - 1, Math.floor(progress * frameCount));
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(attack.angle);
          ctx.globalAlpha = 0.82;
          ctx.drawImage(
            fx,
            frameIndex * frameWidth,
            0,
            frameWidth,
            frameHeight,
            -attack.radius * 0.8,
            -attack.radius * 0.26,
            attack.radius * 1.6,
            attack.radius * 0.52
          );
          ctx.restore();
          ctx.globalAlpha = 1;
        } else {
          ctx.strokeStyle = "rgba(255, 208, 82, 0.85)";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(ax, ay, attack.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const px = p.x - cameraX;
      const py = p.y - cameraY + bob;
      const legsImage = spritesRef.current["player-legs"];
      if (hasSprite("player-legs") && legsImage) {
        const frameWidth = 12;
        const frameHeight = 17;
        const frameCount = Math.floor(legsImage.width / frameWidth);
        const frameIndex = isMovingNow && frameCount > 0 ? Math.floor(p.walkTime) % frameCount : 2;
        const angle = Math.atan2(p.dirY, p.dirX);
        ctx.save();
        ctx.translate(px, py + 7);
        ctx.rotate(angle);
        ctx.drawImage(
          legsImage,
          frameIndex * frameWidth,
          0,
          frameWidth,
          frameHeight,
          -12,
          -10,
          24,
          20
        );
        ctx.restore();
      }

      const heroImage = spritesRef.current["hero"];
      if (hasSprite("hero") && heroImage) {
        ctx.globalAlpha = gameOver ? 0.45 : 1;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(p.dirY, p.dirX));
        ctx.drawImage(heroImage, -21, -31, 42, 42);
        ctx.restore();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = gameOver ? "#7a7d8a" : "#5bd6a1";
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (mouseTargetRef.current) {
        const tx = mouseTargetRef.current.x - cameraX;
        const ty = mouseTargetRef.current.y - cameraY;
        ctx.strokeStyle = "rgba(132, 227, 194, 0.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 9, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (gameOver) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#fff";
        ctx.font = "700 40px 'Segoe UI'";
        ctx.textAlign = "center";
        ctx.fillText("You Died", canvas.width / 2, canvas.height / 2);
      }

      animationId = requestAnimationFrame(render);
    };

    animationId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationId);
  }, [gameOver]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();

      const rect = canvas.getBoundingClientRect();
      const sx = ((event.clientX - rect.left) / rect.width) * canvas.width;
      const sy = ((event.clientY - rect.top) / rect.height) * canvas.height;
      const p = playerRef.current;
      const cameraX = clamp(p.x - canvas.width / 2, 0, WORLD_WIDTH - canvas.width);
      const cameraY = clamp(p.y - canvas.height / 2, 0, WORLD_HEIGHT - canvas.height);
      mouseTargetRef.current = {
        x: clamp(sx + cameraX, 0, WORLD_WIDTH),
        y: clamp(sy + cameraY, 0, WORLD_HEIGHT)
      };
    };

    canvas.addEventListener("mousedown", onMouseDown);
    return () => {
      canvas.removeEventListener("mousedown", onMouseDown);
    };
  }, []);

  const handleAuth = async () => {
    setAuthMessage("");
    try {
      const fn = mode === "signup" ? signUp : logIn;
      const result = await fn(email, password);
      setToken(result.token);
      setUserEmail(result.user.email);
      localStorage.setItem("diablo_token", result.token);
      localStorage.setItem("diablo_email", result.user.email);
      setAuthMessage(`${mode === "signup" ? "登録完了" : "ログイン成功"}: ${result.user.email}`);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "認証に失敗しました。");
    }
  };

  const logout = () => {
    setToken(null);
    setUserEmail("");
    localStorage.removeItem("diablo_token");
    localStorage.removeItem("diablo_email");
  };

  const resetRun = () => {
    const p = playerRef.current;
    p.x = WORLD_WIDTH / 2;
    p.y = WORLD_HEIGHT / 2;
    p.hp = p.maxHp;
    p.hitCooldown = 0;
    p.attackCooldown = 0;
    p.dirX = 1;
    p.dirY = 0;
    p.walkTime = 0;
    enemiesRef.current = Array.from({ length: ENEMY_COUNT }, (_, i) => randomEnemy(i + 1));
    attacksRef.current = [];
    enemyShotsRef.current = [];
    dropsRef.current = [];
    obstaclesRef.current = generateObstacles();
    mouseTargetRef.current = null;
    setLootBag({});
    setGameOver(false);
  };

  return (
    <div className="layout">
      <section className="panel game-panel">
        <header className="panel-header">
          <h1>ディアブロ風 Web プロトタイプ</h1>
          <p>WASD または矢印で移動 / 左クリック移動 / スペースで攻撃</p>
        </header>

        <div className="hud-row">
          <div className="hud-box">HP {hud.hp}/{hud.maxHp}</div>
          <div className="hud-box">レベル {hud.level}</div>
          <div className="hud-box">EXP {hud.exp}</div>
          <div className="hud-box">撃破数 {hud.kills}</div>
        </div>

        <canvas ref={canvasRef} width={960} height={540} className="game-canvas" />

        {gameOver && (
          <button className="action-btn" onClick={resetRun}>
            リスポーン
          </button>
        )}
      </section>

      <section className="panel side-panel">
        <h2>アカウント</h2>
        <div className="auth-mode">
          <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>ログイン</button>
          <button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>新規登録</button>
        </div>

        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="メールアドレス" />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="パスワード（8文字以上）"
          type="password"
        />
        <button className="action-btn" onClick={handleAuth}>送信</button>

        {isAuthed ? (
          <p className="status ok">ログイン中: {userEmail}</p>
        ) : (
          <p className="status">未ログイン</p>
        )}
        <p className="status">{authMessage}</p>
        {isAuthed && (
          <button className="ghost-btn" onClick={logout}>
            ログアウト
          </button>
        )}

        <hr />

        <h2>ランキング</h2>
        <div className="auth-mode">
          <button className={sortBy === "level" ? "active" : ""} onClick={() => setSortBy("level")}>レベル順</button>
          <button className={sortBy === "exp" ? "active" : ""} onClick={() => setSortBy("exp")}>EXP順</button>
        </div>
        <button className="ghost-btn" onClick={() => void refreshRanking(sortBy)}>
          更新
        </button>
        {rankingError && <p className="status">{rankingError}</p>}

        <ol className="ranking-list">
          {ranking.map((row) => (
            <li key={row.id}>
              <span>#{row.rank} {row.name}</span>
              <span>レベル {row.level} / EXP {row.exp}</span>
            </li>
          ))}
        </ol>

        <hr />

        <h2>ドロップ</h2>
        <p className="status">敵を倒すとドロップします。近づくと自動取得します。</p>
        <ul className="loot-list">
          {Object.entries(lootBag).length === 0 && <li>なし</li>}
          {Object.entries(lootBag).map(([name, count]) => (
            <li key={name}>
              <span>{name}</span>
              <span>x{count}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default App;
