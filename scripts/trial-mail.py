"""Deliver a trial sign-in code. Credentials are supplied by the service manager."""

import json
import os
import re
import smtplib
import ssl
import sys
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from pathlib import Path


def deliver():
    auth = json.loads((Path(os.environ["CREDENTIALS_DIRECTORY"]) / "outbound").read_text())
    sender = auth["sender"]
    if not re.fullmatch(r"[a-zA-Z0-9._-]+@(?:mail\.)?ustc\.edu\.cn", sender):
        return 2
    message = EmailMessage()
    message["From"] = f"Campus Lumen <{sender}>"
    message["Date"] = formatdate(localtime=True)
    message["Message-ID"] = make_msgid(domain=sender.split("@")[1])
    if sys.argv[1:] == ["--check-self"]:
        message["To"] = sender
        message["Subject"] = "Campus Lumen 发信测试"
        message.set_content("这是您发起的试用站发信测试，无需回复。")
    else:
        data = json.load(sys.stdin)
        target, code = data["address"], data["code"]
        if not re.fullmatch(r"[a-z0-9._'-]+@mail\.ustc\.edu\.cn", target) or not re.fullmatch(
            "[0-9]{6}", code
        ):
            return 2
        message["To"] = target
        message["Subject"] = "Campus Lumen 登录验证码"
        message.set_content(
            f"你的验证码是 {code}，5 分钟内有效。\n\n此验证码仅供本人登录 Campus Lumen，请勿转发。如果你没有发起登录，请忽略本邮件。"
        )
    with smtplib.SMTP_SSL(
        "mail.ustc.edu.cn", 465, timeout=12, context=ssl.create_default_context()
    ) as server:
        server.login(sender, auth["password"])
        server.send_message(message)
    return 0


try:
    sys.exit(deliver())
except smtplib.SMTPAuthenticationError as exc:
    if exc.smtp_code == 535:
        sys.exit(35)
    if exc.smtp_code in (454, 421):
        sys.exit(45)
    if exc.smtp_code in (550, 553, 554):
        sys.exit(55)
    sys.exit(3)
except smtplib.SMTPException:
    sys.exit(4)
except Exception:
    sys.exit(5)
