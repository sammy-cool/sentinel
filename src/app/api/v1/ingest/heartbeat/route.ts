import { NextRequest, NextResponse } from 'next/server';
import { serverStore } from '@/lib/serverStore';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const body = await req.json();

    const {
      projectId,
      nodeId,
      name,
      role = 'Backend Service',
      cpuPercent = 0,
      ramPercent = 0,
      heapUsedMb = 0,
      heapTotalMb = 0,
      eventLoopLagMs = 0,
      diskUsagePercent = 25,
      networkThroughputMb = 1.2,
      uptimeHours = 1,
      status = 'healthy',
    } = body;

    if (!projectId || !nodeId) {
      return NextResponse.json(
        { success: false, error: 'Missing projectId or nodeId' },
        { status: 400 }
      );
    }

    if (!serverStore.validateKey(projectId, authHeader)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid ingestion key' },
        { status: 401 }
      );
    }

    serverStore.recordServerNode({
      id: nodeId,
      projectId,
      name: name || nodeId,
      role,
      cpuPercent: Number(cpuPercent),
      ramPercent: Number(ramPercent),
      heapUsedMb: Number(heapUsedMb),
      heapTotalMb: Number(heapTotalMb),
      eventLoopLagMs: Number(eventLoopLagMs),
      diskUsagePercent: Number(diskUsagePercent),
      networkThroughputMb: Number(networkThroughputMb),
      uptimeHours: Number(uptimeHours),
      status,
    });

    return NextResponse.json({ success: true, recorded: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Internal Heartbeat Error' },
      { status: 500 }
    );
  }
}
