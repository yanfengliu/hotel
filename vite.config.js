import { defineConfig } from 'vite';
export default defineConfig({
  base:'./',
  build:{rolldownOptions:{input:{hotel:'index.html',study:'study.html',routes:'routes.html',curb:'curb.html',motion:'motion.html',guestDay:'guest-day.html',kitchen:'kitchen.html'}}}
});
