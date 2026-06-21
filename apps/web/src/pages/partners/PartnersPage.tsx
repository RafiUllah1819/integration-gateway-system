import { useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { usePartners, useUpdatePartner } from '../../hooks/usePartners';
import { CreatePartnerModal } from './CreatePartnerModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageSpinner } from '../../components/ui/Spinner';
import { Table, Thead, Tbody, Tr, Th, Td } from '../../components/ui/Table';
import { formatDate } from '../../utils/format';

export default function PartnersPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data: partners, isLoading, isError } = usePartners();
  const { mutate: updatePartner, isPending: isUpdating } = useUpdatePartner();

  if (isLoading) return <PageSpinner />;
  if (isError) return (
    <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
      Failed to load partners. Check that the API server is running.
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Partners</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {partners?.length ?? 0} partner{partners?.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <PlusCircle size={16} />
          New Partner
        </Button>
      </div>

      {/* Table */}
      <Card className="!p-0 overflow-hidden">
        {partners?.length === 0 ? (
          <EmptyState
            title="No partners yet"
            description="Create a partner to generate an API key and start receiving jobs."
          />
        ) : (
          <Table>
            <Thead>
              <Tr>
                <Th>Name</Th>
                <Th>Key Prefix</Th>
                <Th>Webhook URL</Th>
                <Th>Status</Th>
                <Th>Created</Th>
                <Th />
              </Tr>
            </Thead>
            <Tbody>
              {partners?.map((partner) => (
                <Tr key={partner.id}>
                  <Td className="font-medium text-gray-900">{partner.name}</Td>
                  <Td>
                    <span className="font-mono text-xs text-gray-500">{partner.apiKeyPrefix}…</span>
                  </Td>
                  <Td className="max-w-xs truncate text-gray-500">
                    {partner.webhookUrl ? (
                      <span title={partner.webhookUrl}>{partner.webhookUrl}</span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </Td>
                  <Td>
                    <Badge variant={partner.isActive ? 'success' : 'neutral'}>
                      {partner.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </Td>
                  <Td className="text-gray-500">{formatDate(partner.createdAt)}</Td>
                  <Td>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isUpdating}
                      onClick={() =>
                        updatePartner({ id: partner.id, isActive: !partner.isActive })
                      }
                    >
                      {partner.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>

      <CreatePartnerModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
    </div>
  );
}
