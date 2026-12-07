package com.kalidroid.permission

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * 安全受限的普通权限执行器：
 * - 仅允许执行与 contracts/tool-registry.json 对齐的只读白名单命令；
 * - 固定安全参数列表，拒绝任意 shell 拼接；
 * - 通过 ProcessRunner 强制超时保护（4s）与并行有界流读取（上限 8KB/2KB），避免管道死锁或挂起。
 */
class NormalExecutor : CommandExecutor {
    private val allowedSpecs: Map<String, List<String>> = mapOf(
        "date" to listOf("date"),
        "uname" to listOf("uname", "-a"),
        "hostname" to listOf("hostname"),
        "whoami" to listOf("whoami"),
        "id" to listOf("id"),
        "uptime" to listOf("uptime"),
        "pwd" to listOf("pwd"),
        "df" to listOf("df", "-h", "/"),
        "free" to listOf("free", "-h"),
        "ls" to listOf("ls", "-lah")
    )

    override fun exec(command: String): ExecResult {
        val token = command.trim().split("\\s+".toRegex()).firstOrNull().orEmpty()
        val argv = allowedSpecs[token]
        if (argv == null) {
            return ExecResult(
                ok = false,
                stderr = "命令不在白名单: $token。允许: ${allowedSpecs.keys.joinToString(" ")}",
                denied = true
            )
        }
        return try {
            ProcessRunner.run(
                ProcessBuilder(argv).start(),
                timeoutMs = TIMEOUT_MS,
                maxStdoutBytes = MAX_STDOUT_BYTES,
                maxStderrBytes = MAX_STDERR_BYTES
            )
        } catch (e: Exception) {
            ExecResult(ok = false, stderr = e.message ?: "exec failed")
        }
    }

    override suspend fun execAsync(command: String): ExecResult = withContext(Dispatchers.IO) {
        exec(command)
    }

    companion object {
        private const val TIMEOUT_MS = 4_000L
        private const val MAX_STDOUT_BYTES = 8 * 1024
        private const val MAX_STDERR_BYTES = 2 * 1024
    }
}
