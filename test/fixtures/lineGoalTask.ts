import type { TaskTurnpoint } from '../../src/types';

export const lineGoalTask: TaskTurnpoint[] = [
  {
    lat: 45.0,
    lng: 7.0,
    radius: 300,
    type: 'takeoff',
    mode: 'entry',
    goalType: 'cylinder',
    name: 'TO',
  },
  {
    lat: 45.015,
    lng: 7.02,
    radius: 1500,
    type: 'start',
    mode: 'entry',
    goalType: 'cylinder',
    name: 'SS',
  },
  {
    lat: 45.04,
    lng: 7.08,
    radius: 600,
    type: 'turnpoint',
    mode: 'entry',
    goalType: 'cylinder',
    name: 'TP1',
  },
  {
    lat: 45.055,
    lng: 7.11,
    radius: 500,
    type: 'turnpoint',
    mode: 'entry',
    goalType: 'cylinder',
    name: 'TP2',
  },
  {
    lat: 45.055,
    lng: 7.11,
    radius: 400,
    type: 'goal',
    mode: 'entry',
    goalType: 'line',
    name: 'Goal line',
  },
];
