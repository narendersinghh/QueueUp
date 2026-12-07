import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { ReportsService } from '@gitroom/nestjs-libraries/database/prisma/reports/reports.service';
import { ClientReportQueryDto } from '@gitroom/nestjs-libraries/dtos/reports/client.report.dto';

// The monthly reports the agency sends to its clients (CSV or printed)
@ApiTags('Reports')
@Controller('/reports')
export class ReportsController {
  constructor(private _reportsService: ReportsService) {}

  @Get('/client')
  getClientReport(
    @GetOrgFromRequest() org: Organization,
    @Query() query: ClientReportQueryDto
  ) {
    return this._reportsService.getClientReport(org, query);
  }
}
