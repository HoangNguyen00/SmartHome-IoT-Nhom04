Import("env")

import os
import subprocess

project = env.subst("$PROJECT_DIR")
root = os.path.abspath(os.path.join(project, "..", ".."))
generated = os.path.join(env.subst("$BUILD_DIR"), "generated")
header = os.path.join(generated, "mqtt_config.h")
try:
    subprocess.run(["node", os.path.join(root, "scripts", "mqtt-config.js"), "header", header], check=True)
except (OSError, subprocess.CalledProcessError) as error:
    raise RuntimeError("Không thể tạo cấu hình MQTT cho firmware: " + str(error))
env.Append(CPPPATH=[generated])
