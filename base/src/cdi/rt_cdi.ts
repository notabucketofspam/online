import { Router } from "express";
import { redisClient } from "../express_app.ts";
import { rt_banquet } from "./banquet.ts";
import { rt_banquet_NEO } from "./banquet-neo.ts";
import { createQuakeRouter } from "./quake-router.ts";

const router = Router();

router.use("/banquet", rt_banquet);
router.use("/banquet_neo", rt_banquet_NEO);
router.use("/quake", createQuakeRouter(redisClient));

export {
	router as rt_cdi
};
