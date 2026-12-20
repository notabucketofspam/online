import oracledb from 'oracledb';
import * as cron from 'cron';
import { express_app, isAuthenticated } from './express_app.ts';
import { setPool, checkPlease } from './db.ts';
import { rt_users } from './api/users.ts'; 
import { grandFacade } from './punch/udp.ts';
import { rt_punch } from "./punch/rt_punch.ts";
import { initWSS } from "./punch/punch.ts";
import { rt_pkey } from "./api/product_key.ts";
import { rt_legacy } from "./legacy.ts";
import { rt_livekit } from "./livekit/rt_livekit.ts";
import { rt_cdi } from "./cdi/rt_cdi.ts";
import { rt_baltimore } from "./dmv/baltimore.ts";
import { initAnacostia } from "./dmv/anacostia.ts";
import { rt_captcha } from "./malware/captcha.js";
import { getExpressRoutes } from "./malware/list_routes.ts";
import { init_poolrooms } from "./cdi/poolrooms.ts";

import http from "node:http";
import stream from "node:stream";
import * as ws from "ws";

express_app.use(rt_legacy);
express_app.use("/api/users", rt_users);
express_app.use("/api/punch", isAuthenticated, rt_punch);
express_app.use("/api/pkey", isAuthenticated, rt_pkey);
express_app.use("/api/livekit",rt_livekit);
express_app.use("/api/cdi", rt_cdi);
express_app.use("/api/dmv", rt_baltimore);
express_app.use("/api/captcha", rt_captcha);

import { astext } from "./util_dump.ts";

process.env.TNS_ADMIN = "./Wallet_ValuedCustomer/";

let pool: oracledb.Pool;

const job = new cron.CronJob('39 6 * * *', checkPlease);

const wsservers: Set<ws.WebSocketServer> = new Set();

async function init() {
	const user = astext("keys/db_user");
	const password = astext("keys/db_password");
	const connectString = "valuedcustomer_high";

	try {
		pool = await oracledb.createPool({
			user,
			password,
			connectString,
			configDir: "./Wallet_ValuedCustomer/",
			walletLocation: "./Wallet_ValuedCustomer/",
			walletPassword: astext("keys/wallet_pass")
		});
		await init_poolrooms();

		// Set the database connection pool in the db module
		setPool(pool);

		const port = 39600;
		const server_real = express_app.listen(port, () => {
			console.log('\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/\\/');
			console.log(`listening on ${port}`);
		});

		// console.log(getExpressRoutes(express_app));

		wsservers.add(initWSS());
		wsservers.add(initAnacostia());
		server_real.on('upgrade', onupgrade);

		job.start();

		grandFacade();

	} catch (err) {
		console.error("init error:", err);
	}
}
init();

// Close the default connection pool with 1 second draining, and exit
async function closePoolAndExit() {
	console.log("\nTerminating []");
	try {
		await oracledb.getPool().close(1);
		process.exit(0);
	} catch (err) {
		console.error("closePoolAndExit error:", err);
		process.exit(1);
	}
}
// Close the pool cleanly if Node.js is interrupted
process
	.once('SIGTERM', closePoolAndExit)
	.once('SIGINT', closePoolAndExit);

async function onupgrade(request: http.IncomingMessage, socket: stream.Duplex, head: Buffer) {
	try {
		let hasBeenHandled = false;
		for (const wss of wsservers) {
			if (wss.shouldHandle(request)) {
				hasBeenHandled = true;
				wss.handleUpgrade(request, socket, head, (ws) => {
					wss.emit('connection', ws, request);
				});
				break;
			}
		}
		if (!hasBeenHandled) {
			socket.destroy();
		}
	}catch(err) {
		console.error("onupgrade error:", err);
	}
}

