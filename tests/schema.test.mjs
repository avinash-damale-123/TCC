import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const sql=fs.readFileSync("db/001_init.sql","utf8");
test("private tasks are an explicit visibility class",()=>assert.match(sql,/visibility IN\('personal','assigned','team','project','all'\)/));
test("task records retain accountable owner and creator",()=>{assert.match(sql,/creator_id uuid NOT NULL/);assert.match(sql,/owner_id uuid NOT NULL/)});
test("delegation requests preserve reviewer decisions",()=>{assert.match(sql,/CREATE TABLE IF NOT EXISTS delegation_requests/);assert.match(sql,/reviewer_id uuid/)});
test("audit log exists",()=>assert.match(sql,/CREATE TABLE IF NOT EXISTS audit_log/));
