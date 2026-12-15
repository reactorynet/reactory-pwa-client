/**
 * Circuit trace routing, shared by the trace renderer (which draws it) and the
 * interaction manager (which hit-tests it), so a click lands where the trace is.
 */

import type { Point } from '../../types';

/**
 * Calculate routing waypoints with 45° diagonal support
 * Creates cleaner PCB-style traces with optional diagonal segments
 */
export function calculateManhattanRoute(start: Point, end: Point): Point[] {
  const waypoints: Point[] = [start];

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // Minimum distance for routing decisions
  const minDist = 30;
  const diagonalLength = Math.min(absDx, absDy);

  if (absDx < minDist && absDy < minDist) {
    // Very close - direct diagonal line
    waypoints.push(end);
  } else if (absDy < minDist) {
    // Nearly horizontal - straight line
    waypoints.push(end);
  } else if (absDx < minDist) {
    // Nearly vertical - straight line
    waypoints.push(end);
  } else if (absDx > absDy * 2) {
    // Much more horizontal: horizontal -> 45° diagonal -> horizontal
    const diag = Math.min(diagonalLength, 40);
    const dirY = dy > 0 ? 1 : -1;
    const dirX = dx > 0 ? 1 : -1;

    // First horizontal segment
    const firstH = (absDx - diag) / 2;
    waypoints.push({ x: start.x + firstH * dirX, y: start.y });

    // Diagonal segment
    waypoints.push({ x: start.x + firstH * dirX + diag * dirX, y: start.y + diag * dirY });

    // Continue with remaining vertical if needed
    if (absDy > diag) {
      waypoints.push({ x: start.x + firstH * dirX + diag * dirX, y: end.y });
    }

    waypoints.push(end);
  } else if (absDy > absDx * 2) {
    // Much more vertical: vertical -> 45° diagonal -> vertical
    const diag = Math.min(diagonalLength, 40);
    const dirY = dy > 0 ? 1 : -1;
    const dirX = dx > 0 ? 1 : -1;

    // First vertical segment
    const firstV = (absDy - diag) / 2;
    waypoints.push({ x: start.x, y: start.y + firstV * dirY });

    // Diagonal segment
    waypoints.push({ x: start.x + diag * dirX, y: start.y + firstV * dirY + diag * dirY });

    // Continue with remaining horizontal if needed
    if (absDx > diag) {
      waypoints.push({ x: end.x, y: start.y + firstV * dirY + diag * dirY });
    }

    waypoints.push(end);
  } else {
    // Roughly equal: use 45° diagonal in the middle
    const dirY = dy > 0 ? 1 : -1;
    const dirX = dx > 0 ? 1 : -1;

    // Horizontal start segment
    const horzStart = (absDx - absDy) / 2;
    if (horzStart > 10) {
      waypoints.push({ x: start.x + horzStart * dirX, y: start.y });
    }

    // Full 45° diagonal to the end height
    waypoints.push({ x: end.x - (horzStart > 10 ? horzStart * dirX : 0), y: end.y });

    waypoints.push(end);
  }

  return waypoints;
}
