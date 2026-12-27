# Deploy Manabi on AWS

This puts the whole app on one EC2 server. Caddy adds HTTPS, which browsers require for the microphone. The template is
[`deploy/aws.yaml`](../deploy/aws.yaml).

## Before you start

- Choose one region and use it for every step, for example Mumbai (`ap-south-1`). It needs its default VPC.
- The server, disk and public address are billed until you delete them. Check the
  [AWS calculator](https://calculator.aws) for a `c7i-flex.large`, 30 GB of gp3 disk and one public IPv4 address, and set
  a budget alert in AWS Billing.
- The default `c7i-flex.large` server works on the AWS free plan and uses up its credits. The free plan ends after six
  months or when the credits run out, and AWS then closes the account. Upgrade to a paid plan before that to keep the
  site, and back up the database.

## 1. Save the two secrets

In **Systems Manager → Parameter Store**, create two parameters of type **SecureString** with the default key:

| Name | Value |
|---|---|
| `/manabi/SARVAM_API_KEY` | A Sarvam key used only for this server |
| `/manabi/ADMIN_PASSWORD` | A long password of letters and numbers, up to 72 characters |

## 2. Create the server

1. Open **CloudFormation → Create stack → With new resources**, choose **Upload a template file** and pick
   `deploy/aws.yaml`.
2. Name the stack `manabi` and enter your admin email. Leave the domain empty to get a free `sslip.io` address.
3. Accept the IAM notice and create the stack.
4. Using your own domain? As soon as **ServerAddress** appears in **Outputs**, add an A record that points to it.

The stack finishes before the app does. Allow about 15 minutes for the first build, then open **Website** from **Outputs**.

## 3. Check it

1. Open a sample student, then create your own account.
2. Ask a question by text, then by voice, and select **Listen**.
3. Sign in at `/admin` and check that every service is working.

The live tutor and weekly review also need agents set up in Sarvam. The definitions are in [`agents/`](../agents).

## Look after it

Open a terminal from **EC2 → Instances → manabi → Connect → Session Manager**. No SSH port is open.

| Task | Command |
|---|---|
| Watch the first build | `sudo tail -f /var/log/cloud-init-output.log` |
| Update to the latest `main`, or apply changed secrets | `sudo manabi-update` |
| See errors | `cd /opt/manabi && sudo docker compose logs --tail 100 backend` |
| Back up the database on the server | `cd /opt/manabi && sudo docker compose exec -T postgres pg_dump -U buddy buddy > ~/manabi.sql` |

Update the app with `manabi-update`, not by updating the stack: a stack update can start a new, empty server. For regular
backups, schedule EBS snapshots in **EC2 → Lifecycle Manager**.

## Update on every push

Run this once on the server:

```bash
cd /opt/manabi && sudo git pull --ff-only && sudo ./deploy/enable-auto-update.sh
```

GitHub runs the [tests](../.github/workflows/test.yml) on every push. The server checks `main` every minute, waits for
the tests on the newest commit to pass, backs up the database and deploys that commit. If the tests or the build fail,
the running version stays up. A failed build is tried three times. To retry failed tests, re-run them on GitHub; the
server notices within about 10 minutes. A commit with `[skip ci]` in its message has no tests, so it is not deployed.

Anyone who can push to `main` can change the live site and run code on the server. `sudo manabi-update` deploys `main`
without waiting for the tests.

| Task | Command |
|---|---|
| Follow updates | `sudo journalctl -fu manabi-auto-update` |
| See which commit is live | `sudo cat /opt/manabi/.git/manabi-deployed` |
| List the last seven backups | `sudo ls -lh /var/lib/manabi/backups` |
| Turn it off | `sudo systemctl disable --now manabi-auto-update.timer` |

## Remove it

Delete the stack in CloudFormation. The disk is kept so data isn't lost by accident. Delete it under **EC2 → Volumes**
when you no longer need it, or it keeps costing money.

## If something fails

| Problem | Check |
|---|---|
| The site doesn't open after 20 minutes | The build log above. A missing secret shows as `ParameterNotFound`: add it, then run `sudo manabi-update`. |
| No HTTPS | `cd /opt/manabi && sudo docker compose logs caddy`. With your own domain, check its A record. |
| Ask Manabi is unavailable | The Sarvam key and its remaining credit, then `sudo docker compose logs litellm` |
