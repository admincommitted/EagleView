// PM2 app of EagleView. Start with: pm2 start ecosystem.config.cjs   (first time on a PC: deploy\setup-pm2.bat)
// One process is enough: the backend (PORT in node-backend\.env, 5001) also serves the built frontend
// (frontend "npm run build" writes node-backend\public), the field app and socket.io.
// The DSC signer (START_SIGNER.bat, port 5050) needs the USB token and its own window, so it stays outside PM2.

const path = require('node:path')

const logs = path.join(__dirname, 'logs')

module.exports = {
  apps: [
    {
      name: 'eagleview',
      cwd: path.join(__dirname, 'node-backend'),
      script: 'src/server.js',
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
      // PM2 restarts the process above this. It was 1G, and on 27-Dec-2026 that cut the server off in the middle of a
      // run of AI readings: Node lets its memory grow well past 1 GB before it tidies up, so a busy but healthy server
      // crossed the line. Now it is only a last guard against a process that really runs away; the server writes its
      // memory to the log (node-backend/src/utils/serverHealth.js) so a slow growth is seen long before this.
      max_memory_restart: '3G',
      kill_timeout: 10000, // time to close the database and WhatsApp session cleanly
      out_file: path.join(logs, 'eagleview-out.log'),
      error_file: path.join(logs, 'eagleview-error.log'),
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
}
