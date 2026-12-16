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
      max_memory_restart: '1G',
      kill_timeout: 10000, // time to close the database and WhatsApp session cleanly
      out_file: path.join(logs, 'eagleview-out.log'),
      error_file: path.join(logs, 'eagleview-error.log'),
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
}
