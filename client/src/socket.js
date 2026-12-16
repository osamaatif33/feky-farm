import { io } from 'socket.io-client';
import { getToken } from './api.js';

let socket = null;
let currentToken = null;

export function connectSocket() {
  const token = getToken();
  if (!token) return null;
  if (socket && currentToken === token) {
    if (!socket.connected) socket.connect();
    return socket;
  }
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  currentToken = token;
  socket = io('/', { auth: { token }, transports: ['websocket', 'polling'] });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
    currentToken = null;
  }
}
