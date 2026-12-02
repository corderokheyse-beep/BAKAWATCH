<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $workerId = DB::table('users')
            ->where('role', 'field_worker')
            ->where('is_active', true)
            ->orderByRaw("CASE WHEN LOWER(name) LIKE '%marlon catipon%' THEN 0 ELSE 1 END")
            ->value('id');

        $reviewerId = DB::table('users')
            ->whereIn('role', ['menro', 'admin', 'staff'])
            ->where('is_active', true)
            ->orderByRaw("CASE WHEN role = 'menro' THEN 0 WHEN role = 'admin' THEN 1 ELSE 2 END")
            ->value('id');

        $userId = $workerId ?? $reviewerId;
        if (! $userId) {
            return;
        }

        $photoEntry = fn (string $file) => [
            'url'       => "/api/uploads/reports/{$file}",
            'public_id' => "local:reports/{$file}",
        ];

        $records = [
            [
                'title'         => 'Monitoring and Documentation of Reported Mangrove Cutting (Brgy. Sta. Theresa)',
                'description'   => 'Conducted monitoring and documentation of a reported incident involving mangrove cutting in Barangay Sta. Theresa. The activity involved checking the reported area and documenting the condition of the affected mangrove vegetation to support the municipality’s environmental monitoring and protection efforts.',
                'category'      => 'damage',
                'report_type'   => 'threat',
                'threat_type'   => 'illegal_cutting',
                'severity'      => 'high',
                'status'        => 'resolved',
                'location_name' => 'Barangay Sta. Theresa, Gloria, Oriental Mindoro',
                'latitude'      => 12.9179488,
                'longitude'     => 121.4848000,
                'admin_notes'   => 'Documented by Bantay Bakawan to support municipal environmental monitoring and protection efforts.',
                'created_at'    => '2026-02-24 09:00:00',
                'photos'        => [
                    $photoEntry('bb-mon-statheresa-1.jpg'),
                    $photoEntry('bb-mon-statheresa-2.jpg'),
                    $photoEntry('bb-mon-statheresa-3.jpg'),
                    $photoEntry('bb-mon-statheresa-4.jpg'),
                    $photoEntry('bb-mon-statheresa-5.jpg'),
                    $photoEntry('bb-mon-statheresa-6.jpg'),
                ],
            ],
            [
                'title'         => 'Monitoring and Reporting of Illegal Mangrove Cutting (Brgy. Tambong Beach)',
                'description'   => 'Documented a reported incident involving illegal mangrove cutting at Barangay Tambong Beach. The report served as a basis for subsequent inspection and verification by the concerned personnel.',
                'category'      => 'damage',
                'report_type'   => 'threat',
                'threat_type'   => 'illegal_cutting',
                'severity'      => 'high',
                'status'        => 'resolved',
                'location_name' => 'Barangay Tambong Beach, Gloria, Oriental Mindoro',
                'latitude'      => 12.9720401,
                'longitude'     => 121.4912000,
                'admin_notes'   => 'Served as basis for on-site inspection and verification by MENRO and Bantay Bakawan personnel.',
                'created_at'    => '2026-03-16 10:00:00',
                'photos'        => [
                    $photoEntry('bb-mon-tambong-1.jpg'),
                    $photoEntry('bb-mon-tambong-2.jpg'),
                    $photoEntry('bb-mon-tambong-3.jpg'),
                ],
            ],
            [
                'title'         => 'Inspection and Verification of Reported Illegal Mangrove Cutting (Brgy. Tambong)',
                'description'   => 'Participated in the inspection and verification of the reported illegal cutting of mangroves. The activity involved on-site assessment and photographic documentation of the affected area to establish the reported environmental concern and support appropriate monitoring and enforcement actions.',
                'category'      => 'damage',
                'report_type'   => 'threat',
                'threat_type'   => 'illegal_cutting',
                'severity'      => 'high',
                'status'        => 'resolved',
                'location_name' => 'Barangay Tambong, Gloria, Oriental Mindoro',
                'latitude'      => 12.9720401,
                'longitude'     => 121.4912000,
                'admin_notes'   => 'On-site assessment and photographic verification completed on March 18, 2026 to support monitoring and enforcement actions.',
                'created_at'    => '2026-03-18 10:30:00',
                'photos'        => [
                    $photoEntry('bb-mon-tambong-1.jpg'),
                    $photoEntry('bb-mon-tambong-2.jpg'),
                    $photoEntry('bb-mon-tambong-3.jpg'),
                ],
            ],
            [
                'title'         => 'Assistance during DENR-CENRO Roxas Rapid Biodiversity-Friendly Enterprise (BDFE) Activity',
                'description'   => 'Assisted DENR-CENRO Roxas in the conduct of the Rapid Biodiversity-Friendly Enterprise (BDFE) activity. The assistance supported the coordination and implementation of the activity in line with biodiversity conservation and the promotion of biodiversity-friendly livelihood and enterprise initiatives.',
                'category'      => 'restoration',
                'report_type'   => 'event_accomplishment',
                'threat_type'   => null,
                'severity'      => 'low',
                'status'        => 'resolved',
                'location_name' => 'Gloria, Oriental Mindoro',
                'latitude'      => 12.9349593,
                'longitude'     => 121.4880000,
                'admin_notes'   => 'Inter-agency coordination with DENR-CENRO Roxas for biodiversity conservation and BDFE livelihood initiatives.',
                'created_at'    => '2026-03-18 14:00:00',
                'photos'        => [
                    $photoEntry('bb-act-bdfe-1.jpg'),
                    $photoEntry('bb-act-bdfe-2.jpg'),
                    $photoEntry('bb-act-bdfe-3.jpg'),
                ],
            ],
            [
                'title'         => 'Installation of Mangrove Information, Education, and Communication (IEC) Tarp',
                'description'   => 'Installed a mangrove Information, Education, and Communication (IEC) tarp to help disseminate information and raise public awareness on the importance of mangrove ecosystems, their protection, and conservation.',
                'category'      => 'restoration',
                'report_type'   => 'event_accomplishment',
                'threat_type'   => null,
                'severity'      => 'low',
                'status'        => 'resolved',
                'location_name' => 'Gloria, Oriental Mindoro',
                'latitude'      => 12.9349593,
                'longitude'     => 121.4880000,
                'admin_notes'   => 'IEC tarp installed on November 25, 2026 to promote community awareness on mangrove conservation.',
                'created_at'    => '2026-11-25 09:30:00',
                'photos'        => [
                    $photoEntry('bb-act-iec-1.jpg'),
                    $photoEntry('bb-act-iec-2.jpg'),
                ],
            ],
        ];

        foreach ($records as $item) {
            if (DB::table('reports')->where('title', $item['title'])->exists()) {
                continue;
            }

            $first = $item['photos'][0];
            DB::table('reports')->insert([
                'user_id'         => $userId,
                'title'           => $item['title'],
                'description'     => $item['description'],
                'image_url'       => $first['url'],
                'image_public_id' => $first['public_id'],
                'photos'          => json_encode($item['photos']),
                'latitude'        => $item['latitude'],
                'longitude'       => $item['longitude'],
                'location_name'   => $item['location_name'],
                'status'          => $item['status'],
                'category'        => $item['category'],
                'report_type'     => $item['report_type'],
                'threat_type'     => $item['threat_type'],
                'severity'        => $item['severity'],
                'admin_notes'     => $item['admin_notes'],
                'reviewed_by'     => $reviewerId,
                'reviewed_at'     => $item['created_at'],
                'created_at'      => $item['created_at'],
                'updated_at'      => $item['created_at'],
            ]);
        }
    }

    public function down(): void
    {
        DB::table('reports')->whereIn('title', [
            'Monitoring and Documentation of Reported Mangrove Cutting (Brgy. Sta. Theresa)',
            'Monitoring and Reporting of Illegal Mangrove Cutting (Brgy. Tambong Beach)',
            'Inspection and Verification of Reported Illegal Mangrove Cutting (Brgy. Tambong)',
            'Assistance during DENR-CENRO Roxas Rapid Biodiversity-Friendly Enterprise (BDFE) Activity',
            'Installation of Mangrove Information, Education, and Communication (IEC) Tarp',
        ])->delete();
    }
};
