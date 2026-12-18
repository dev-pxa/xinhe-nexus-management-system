#!/usr/bin/env bash
# Run against a fresh, isolated MySQL schema and disposable Redis only.
set -eu
: "${XINHE_AI_TEST_JDBC_URL:?需配置全新隔离库}"
: "${XINHE_AI_TEST_DB_USER:?需配置隔离账号}"
: "${XINHE_AI_TEST_DB_PASSWORD:?需配置隔离库密码}"
: "${XINHE_AI_TEST_REDIS_PORT:?需配置隔离 Redis}"
cd "${AI_BACKEND_DIR:-$(dirname "$0")/../../../xinhe-nexus}"
fixtures="${AI_FIXTURE_DIR:-$PWD/xinhe-management/target/ai269}"
mkdir -p "$fixtures"
fixtures="$(cd "$fixtures" && pwd)"
if [ -n "$(ls -A "$fixtures")" ]; then echo '请指定新的 AI_FIXTURE_DIR 以免混入旧样本' >&2; exit 1; fi
mvn -pl xinhe-management -am -Dsurefire.failIfNoSpecifiedTests=false '-Dtest=com.xinhe.nexus.management.ai.*Test' \
 -Dai.meter="$fixtures/meter.json" -Dai.staff="$fixtures/staff.json" -Dai.usage="$fixtures/usage.json" \
 -Dai.legacy="$fixtures/legacy.json" -Dai.expansion="$fixtures/expansion.json" \
 -Dai.oa.fixtures="$fixtures/oa.json" -Dai.fixtures="$fixtures/fixtures.json" test
for name in meter staff usage legacy expansion oa fixtures; do
 test -s "$fixtures/$name.json" || { echo "缺少 $name，检查隔离测试是否跳过" >&2; exit 1; }
done
