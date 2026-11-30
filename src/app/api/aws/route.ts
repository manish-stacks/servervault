import { NextResponse } from "next/server";
import { z } from "zod";
import { EC2Client, DescribeInstancesCommand } from "@aws-sdk/client-ec2";
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { auth, audit, bad } from "@/lib/api";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { AwsAccount, Credential } from "@/models";

const Schema = z.object({
  alias: z.string().min(1).max(80),
  description: z.string().max(200).default(""),
  region: z.string().min(1).default("us-east-1"),
  accessKeyId: z.string().min(1),
  secretAccessKey: z.string().min(1),
});

export async function GET(req: Request) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const discoverId = new URL(req.url).searchParams.get("discover");
  if (discoverId) {
    const acc: any = await AwsAccount.findOne({ _id: discoverId, org: a.s.org }).lean();
    if (!acc) return bad("AWS account not found", 404);
    const cred: any = await Credential.findById(acc.credential).lean();
    const secret = decryptSecret<{ accessKeyId: string; secretAccessKey: string }>(cred);
    const ec2 = new EC2Client({
      region: acc.region,
      credentials: { accessKeyId: secret.accessKeyId, secretAccessKey: secret.secretAccessKey },
    });
    const res = await ec2.send(new DescribeInstancesCommand({}));
    const instances = (res.Reservations || []).flatMap((r) =>
      (r.Instances || []).map((i) => ({
        id: i.InstanceId,
        name: i.Tags?.find((t) => t.Key === "Name")?.Value || i.InstanceId,
        state: i.State?.Name,
        type: i.InstanceType,
        publicIp: i.PublicIpAddress || null,
        privateIp: i.PrivateIpAddress || null,
        az: i.Placement?.AvailabilityZone,
      }))
    );
    return NextResponse.json({ instances });
  }
  const accounts = await AwsAccount.find({ org: a.s.org }).sort({ createdAt: -1 }).lean();
  return NextResponse.json(accounts);
}

export async function POST(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const d = parsed.data;

  let ident: any;
  try {
    const sts = new STSClient({
      region: d.region,
      credentials: { accessKeyId: d.accessKeyId, secretAccessKey: d.secretAccessKey },
    });
    ident = await sts.send(new GetCallerIdentityCommand({}));
  } catch (e: any) {
    return bad(`AWS credentials check failed: ${e?.message || "Invalid credentials"}`, 400);
  }

  const cred = await Credential.create({
    org: a.s.org,
    kind: "aws",
    ...encryptSecret({ accessKeyId: d.accessKeyId, secretAccessKey: d.secretAccessKey }),
  });

  const acc = await AwsAccount.create({
    org: a.s.org,
    alias: d.alias,
    description: d.description,
    region: d.region,
    authType: "iam-keys",
    accountId: ident.Account,
    arn: ident.Arn,
    credential: cred._id,
  });

  await audit(a.s, "aws.create", `${acc._id}:${d.alias}`);
  return NextResponse.json(acc, { status: 201 });
}

export async function DELETE(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return bad("ID required");
  const acc: any = await AwsAccount.findOneAndDelete({ _id: id, org: a.s.org });
  if (!acc) return bad("AWS account not found", 404);
  if (acc.credential) await Credential.deleteOne({ _id: acc.credential });
  await audit(a.s, "aws.delete", id);
  return NextResponse.json({ ok: true });
}
