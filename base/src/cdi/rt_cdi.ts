import { Router } from "express";
import { rt_banquet } from "./banquet.ts";
import { rt_banquet_NEO } from "./banquet-neo.ts";
import { rt_quake } from "./quake-router.ts";

const router = Router();

router.use("/banquet", rt_banquet);
router.use("/banquet_neo", rt_banquet_NEO);
router.use("/quake", rt_quake);

export {
	router as rt_cdi
};
